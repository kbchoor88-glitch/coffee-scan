package com.hussain.coffeescan

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.exifinterface.media.ExifInterface
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

class MainActivity : ComponentActivity() {

    private lateinit var web: WebView
    private var photoUri: Uri? = null
    /** Last photo, sized for AI analysis (base64 JPEG). Kept native-side to avoid huge JS strings. */
    @Volatile private var lastImageB64: String? = null
    private val xb by lazy { XbloomCloud(this) }

    private val takePicture = registerForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val u = photoUri
        if (ok && u != null) processImage(u) else js("onImageCancelled()")
    }

    private val pickImage = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) processImage(uri) else js("onImageCancelled()")
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.parseColor("#151110")
        window.navigationBarColor = Color.parseColor("#151110")
        web = WebView(this)
        web.setBackgroundColor(Color.parseColor("#151110"))
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = true
        web.webViewClient = WebViewClient()
        // Without a WebChromeClient, confirm() and prompt() are silently cancelled.
        web.webChromeClient = WebChromeClient()
        web.addJavascriptInterface(Bridge(), "Android")
        // Android 15+ draws apps behind the status and navigation bars, and a WebView ignores its own
        // padding, so the page sits in a padded frame that keeps it clear of the bars and the keyboard.
        val frame = FrameLayout(this)
        frame.setBackgroundColor(Color.parseColor("#151110"))
        frame.addView(web, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(frame)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowCompat.getInsetsController(window, frame).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
        val gap = (8 * resources.displayMetrics.density).toInt()
        ViewCompat.setOnApplyWindowInsetsListener(frame) { v, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(b.left, b.top + gap, b.right, b.bottom + gap)
            WindowInsetsCompat.CONSUMED
        }
        web.loadUrl("file:///android_asset/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("(window.onBack && window.onBack()) ? 'y' : 'n'") { r ->
                    if (r?.contains("y") != true) finish()
                }
            }
        })
    }

    private fun js(code: String) = runOnUiThread { web.evaluateJavascript(code, null) }

    private fun launchCamera() {
        val dir = File(cacheDir, "images").apply { mkdirs() }
        val f = File(dir, "bag_${System.currentTimeMillis()}.jpg")
        val uri = FileProvider.getUriForFile(this, "$packageName.files", f)
        photoUri = uri
        try {
            takePicture.launch(uri)
        } catch (e: ActivityNotFoundException) {
            js("onImageError(${JSONObject.quote("ما في تطبيق كاميرا")})")
        }
    }

    private fun loadBitmap(uri: Uri, maxSide: Int): Bitmap? {
        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
        var sample = 1
        while (maxOf(opts.outWidth, opts.outHeight) / (sample * 2) >= maxSide) sample *= 2
        val bmp = contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
        } ?: return null
        val rotation = try {
            contentResolver.openInputStream(uri)?.use {
                when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                    else -> 0f
                }
            } ?: 0f
        } catch (e: Exception) { 0f }
        val scale = minOf(1f, maxSide.toFloat() / maxOf(bmp.width, bmp.height))
        if (rotation == 0f && scale == 1f) return bmp
        val m = Matrix().apply { postRotate(rotation); postScale(scale, scale) }
        return Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
    }

    private fun toB64(bmp: Bitmap, maxSide: Int, quality: Int): String {
        val s = minOf(1f, maxSide.toFloat() / maxOf(bmp.width, bmp.height))
        val b = if (s < 1f) Bitmap.createScaledBitmap(bmp, (bmp.width * s).toInt(), (bmp.height * s).toInt(), true) else bmp
        val out = ByteArrayOutputStream()
        b.compress(Bitmap.CompressFormat.JPEG, quality, out)
        return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }

    private fun processImage(uri: Uri) {
        js("onImageProcessing()")
        thread {
            try {
                val bmp = loadBitmap(uri, 2000) ?: throw Exception("ما قدرت أفتح الصورة")
                lastImageB64 = toB64(bmp, 1568, 85)
                val thumb = toB64(bmp, 360, 70)
                TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
                    .process(InputImage.fromBitmap(bmp, 0))
                    .addOnSuccessListener { t -> sendImage(thumb, t.text) }
                    .addOnFailureListener { sendImage(thumb, "") }
            } catch (e: Exception) {
                js("onImageError(${JSONObject.quote(e.message ?: "خطأ")})")
            }
        }
    }

    private fun sendImage(thumb: String, text: String) {
        val o = JSONObject().put("thumb", "data:image/jpeg;base64,$thumb").put("ocr", text)
        js("onImage($o)")
    }

    inner class Bridge {
        @JavascriptInterface
        fun takePhoto() = runOnUiThread { launchCamera() }

        @JavascriptInterface
        fun pickPhoto() = runOnUiThread { pickImage.launch("image/*") }

        @JavascriptInterface
        fun hasImage(): Boolean = lastImageB64 != null

        @JavascriptInterface
        fun getImage(): String = lastImageB64 ?: ""

        /** provider: "claude" | "gemini". Result delivered to JS onAiResult({ok,status,body}). */
        @JavascriptInterface
        fun aiAnalyze(provider: String, key: String, model: String, prompt: String) {
            val img = lastImageB64
            thread {
                val res = JSONObject()
                try {
                    val (url, headers, body) = if (provider == "gemini") {
                        val parts = org.json.JSONArray()
                            .put(JSONObject().put("inline_data", JSONObject().put("mime_type", "image/jpeg").put("data", img)))
                            .put(JSONObject().put("text", prompt))
                        Triple(
                            "https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent",
                            mapOf("x-goog-api-key" to key),
                            JSONObject()
                                .put("contents", org.json.JSONArray().put(JSONObject().put("parts", parts)))
                                .put("generationConfig", JSONObject().put("responseMimeType", "application/json"))
                        )
                    } else {
                        val content = org.json.JSONArray()
                            .put(JSONObject().put("type", "image").put("source",
                                JSONObject().put("type", "base64").put("media_type", "image/jpeg").put("data", img)))
                            .put(JSONObject().put("type", "text").put("text", prompt))
                        Triple(
                            "https://api.anthropic.com/v1/messages",
                            mapOf("x-api-key" to key, "anthropic-version" to "2023-06-01"),
                            JSONObject().put("model", model).put("max_tokens", 1500)
                                .put("messages", org.json.JSONArray().put(JSONObject().put("role", "user").put("content", content)))
                        )
                    }
                    if (img == null) throw Exception("ما في صورة")
                    val c = URL(url).openConnection() as HttpURLConnection
                    c.requestMethod = "POST"
                    c.connectTimeout = 20000
                    c.readTimeout = 90000
                    c.doOutput = true
                    c.setRequestProperty("content-type", "application/json")
                    headers.forEach { (k, v) -> c.setRequestProperty(k, v) }
                    c.outputStream.use { it.write(body.toString().toByteArray()) }
                    val code = c.responseCode
                    val text = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.readText() ?: ""
                    res.put("ok", code in 200..299).put("status", code).put("body", text)
                } catch (e: Exception) {
                    res.put("ok", false).put("status", 0).put("body", e.message ?: "network error")
                }
                js("onAiResult($res)")
            }
        }

        @JavascriptInterface
        fun openXbloom(): String {
            val pm = packageManager
            val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
            val hit = pm.queryIntentActivities(launcher, 0).firstOrNull {
                it.activityInfo.packageName.contains("xbloom", true) ||
                    it.loadLabel(pm).toString().contains("xbloom", true)
            }
            if (hit != null) {
                val i = pm.getLaunchIntentForPackage(hit.activityInfo.packageName)
                if (i != null) { runOnUiThread { startActivity(i) }; return "opened" }
            }
            runOnUiThread {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://search?q=xBloom%20Coffee&c=apps")))
                } catch (e: ActivityNotFoundException) {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/search?q=xBloom%20Coffee&c=apps")))
                }
            }
            return "store"
        }

        @JavascriptInterface
        fun copyText(text: String) = runOnUiThread {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("recipe", text))
            Toast.makeText(this@MainActivity, "انسخت الوصفة ✓", Toast.LENGTH_SHORT).show()
        }

        @JavascriptInterface
        fun shareText(text: String) = runOnUiThread {
            val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
            startActivity(Intent.createChooser(i, "مشاركة الوصفة"))
        }

        @JavascriptInterface
        fun appVersion(): String = BuildConfig.VERSION_NAME

        @JavascriptInterface
        fun openUrl(url: String) = runOnUiThread {
            try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } catch (_: Exception) {}
        }

        /** Looks for a newer GitHub release; calls JS onUpdate({tag,url}) if there is one. */
        @JavascriptInterface
        fun checkUpdate() {
            thread {
                try {
                    val c = URL("https://api.github.com/repos/kbchoor88-glitch/coffee-scan/releases/latest").openConnection() as HttpURLConnection
                    c.connectTimeout = 10000; c.readTimeout = 10000
                    c.setRequestProperty("Accept", "application/vnd.github+json")
                    if (c.responseCode != 200) return@thread
                    val j = JSONObject(c.inputStream.bufferedReader().readText())
                    val tag = j.optString("tag_name")
                    val latest = tag.removePrefix("build-").toIntOrNull() ?: return@thread
                    if (latest > BuildConfig.VERSION_CODE) {
                        val url = "https://github.com/kbchoor88-glitch/coffee-scan/releases/latest/download/CoffeeScan.apk"
                        js("onUpdate(${JSONObject().put("tag", tag).put("url", url)})")
                    }
                } catch (_: Exception) {}
            }
        }

        @JavascriptInterface
        fun xbStatus(): String = xb.status().toString()

        @JavascriptInterface
        fun xbLogout() = xb.logout()

        @JavascriptInterface
        fun xbLogin(email: String, pass: String) {
            thread {
                val res = JSONObject()
                try { xb.login(email.trim(), pass); res.put("ok", true) }
                catch (e: Exception) { res.put("ok", false).put("err", e.message ?: "ما في إنترنت") }
                res.put("status", xb.status())
                js("onXbLogin($res)")
            }
        }

        @JavascriptInterface
        fun xbSave(recipeJson: String, localId: String) {
            thread {
                val res = JSONObject().put("localId", localId)
                try { res.put("ok", true).put("tableId", xb.saveRecipe(JSONObject(recipeJson))) }
                catch (e: Exception) { res.put("ok", false).put("err", e.message ?: "ما في إنترنت") }
                res.put("debug", "error: ${res.optString("err")}\n${xb.lastError}\n\nsent:\n${xb.lastBody}\n\nreply:\n${xb.lastResp}")
                js("onXbSaved($res)")
            }
        }

        @JavascriptInterface
        fun toast(text: String) = runOnUiThread {
            Toast.makeText(this@MainActivity, text, Toast.LENGTH_SHORT).show()
        }
    }
}
