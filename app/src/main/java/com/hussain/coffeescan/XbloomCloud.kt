package com.hussain.coffeescan

import android.content.Context
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyFactory
import java.security.spec.X509EncodedKeySpec
import javax.crypto.Cipher

/**
 * Saves recipes into the user's xBloom account (they then show up in the official xBloom app).
 * Unofficial: same client API the open-source Xbloom-panel / xbloom-py projects use.
 */
class XbloomCloud(ctx: Context) {
    private val prefs = ctx.getSharedPreferences("xbloom_account", Context.MODE_PRIVATE)

    private val api = "https://client-api.xbloom.com/"
    // The public key every xBloom client uses (from Xbloom-panel / xbloom-py).
    private val pubKeyB64 =
        "MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC4LF40GZ72SdhMyl765K/i4nY5" +
        "CPcHz2Q1IKWKZ9S79xmK7G8pUhbVf4EZLvnNF1+9IvOFQUKV5Z7ZNNviqSpnql9t" +
        "AT+8+J/He0R7pcirvVSxgdr2i9V/C/gmqAEZ5qVTzRnd3uWdFoKzPdEBxP0IporJ" +
        "1VBbCv90yBSOhVxO+QIDAQAB"

    class XbError(msg: String, val expired: Boolean = false) : Exception(msg)

    val email: String get() = prefs.getString("email", "") ?: ""
    val signedIn: Boolean get() = (prefs.getString("token", "") ?: "").isNotEmpty()

    fun status(): JSONObject = JSONObject().put("signedIn", signedIn).put("email", email)

    fun logout() = prefs.edit().clear().apply()

    private fun envelope(auth: Boolean): JSONObject {
        val o = JSONObject()
            .put("interfaceVersion", 20240918)
            .put("skey", "testskey")
            .put("clientType", 2)
            .put("phoneType", "Android")
            .put("languageType", 0)
        if (auth) {
            o.put("memberId", prefs.getLong("member", 0))
            o.put("token", prefs.getString("token", ""))
        }
        return o
    }

    private fun post(endpoint: String, body: String): String {
        val c = URL(api + endpoint).openConnection() as HttpURLConnection
        c.requestMethod = "POST"
        c.connectTimeout = 20000
        c.readTimeout = 30000
        c.doOutput = true
        c.setRequestProperty("Content-Type", "application/json")
        c.setRequestProperty("Referer", "https://share-h5.xbloom.com/")
        c.setRequestProperty("User-Agent", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")
        c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
        val code = c.responseCode
        val text = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.readText() ?: ""
        if (code !in 200..299) throw XbError("xBloom رد بخطأ ($code)")
        return text
    }

    /** RSA PKCS#1 v1.5 in 117-byte chunks, concatenated, base64, sent as a JSON string. */
    private fun postEncrypted(endpoint: String, plain: String): String {
        val key = KeyFactory.getInstance("RSA").generatePublic(X509EncodedKeySpec(Base64.decode(pubKeyB64, Base64.DEFAULT)))
        val cipher = Cipher.getInstance("RSA/ECB/PKCS1Padding")
        val bytes = plain.toByteArray(Charsets.UTF_8)
        val out = ByteArrayOutputStream()
        var off = 0
        while (off < bytes.size) {
            val n = minOf(117, bytes.size - off)
            cipher.init(Cipher.ENCRYPT_MODE, key)
            out.write(cipher.doFinal(bytes, off, n))
            off += n
        }
        val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        return post(endpoint, "\"" + b64 + "\"")
    }

    private fun check(resp: String): JSONObject {
        val d = try { JSONObject(resp) } catch (e: Exception) { throw XbError("رد غريب من xBloom") }
        if (d.optString("result") == "success") return d
        var expired = false
        for (k in listOf("code", "errorCode", "resultCode", "status")) {
            val c = d.opt(k)?.toString()?.toLongOrNull()
            if (c == 10001L || c == 20003L) expired = true
        }
        var msg = "الطلب ما نجح"
        for (k in listOf("msg", "message", "errorMsg", "errorMessage", "error", "reason", "tips", "info")) {
            val s = d.optString(k)
            if (s.isNotEmpty()) { msg = s; break }
        }
        throw XbError(msg, expired)
    }

    fun login(email: String, pass: String) {
        val body = envelope(false).put("email", email).put("password", pass)
        val r = try { JSONObject(post("tMemberLogin.thtml", body.toString())) } catch (e: XbError) { throw e }
        if (r.optString("result") != "success") {
            var msg = "الإيميل أو الباسوورد غلط"
            for (k in listOf("msg", "message", "info", "error")) {
                val s = r.optString(k); if (s.isNotEmpty()) { msg = s; break }
            }
            throw XbError(msg)
        }
        val member = r.optJSONObject("member")?.opt("tableId")?.toString()?.toLongOrNull()
        val token = r.optString("token")
        if (member == null || token.isEmpty()) throw XbError("xBloom ما رجّع جلسة دخول")
        prefs.edit().putString("email", email).putString("pass", pass)
            .putLong("member", member).putString("token", token).apply()
    }

    private fun <T> withRelogin(call: () -> T): T {
        return try { call() } catch (e: XbError) {
            val pass = prefs.getString("pass", "") ?: ""
            if (!e.expired || pass.isEmpty()) throw e
            login(email, pass)
            call()
        }
    }

    /**
     * r: {name, dose, grind, rpm, cupType, color, tableId?, pours:[{name, volume, temperature, flowRate, pattern, pausing, agitate}]}
     * Returns the recipe's tableId in the account.
     */
    fun saveRecipe(r: JSONObject): String {
        if (!signedIn) throw XbError("سجّل دخول حساب xBloom من الإعدادات أول")
        val pours = r.getJSONArray("pours")
        var water = 0.0
        val pd = JSONArray()
        for (i in 0 until pours.length()) {
            val p = pours.getJSONObject(i)
            water += p.getDouble("volume")
            pd.put(JSONObject()
                .put("theName", p.optString("name", if (i == 0) "Bloom" else "Pour ${i + 1}"))
                .put("volume", p.getDouble("volume"))
                .put("temperature", p.getDouble("temperature"))
                .put("flowRate", p.getDouble("flowRate"))
                .put("pattern", p.getInt("pattern"))
                .put("pausing", p.getInt("pausing"))
                .put("isEnableVibrationBefore", 2)
                .put("isEnableVibrationAfter", if (p.optBoolean("agitate", false)) 1 else 2))
        }
        val dose = r.getDouble("dose")
        val tableId = r.optString("tableId", "")
        val create = tableId.isEmpty()
        if (!create) {
            // Updating can be refused (e.g. the pour list changed); then save it as a new recipe
            // and remove the old copy so the account doesn't end up with two.
            try { return send(r, pd, dose, water, tableId) } catch (e: XbError) {
                lastError = "update: ${e.message}"
            }
            val id = send(r, pd, dose, water, "")
            try { delete(tableId) } catch (_: Exception) {}
            return id
        }
        return send(r, pd, dose, water, "")
    }

    var lastError = ""
    var lastBody = ""
    var lastResp = ""

    fun delete(tableId: String) {
        withRelogin {
            check(postEncrypted("tuRecipeDelete.tuhtml", envelope(true).put("tableId", tableId).toString()))
        }
    }

    private fun send(r: JSONObject, pd: JSONArray, dose: Double, water: Double, tableId: String): String {
        val create = tableId.isEmpty()
        return withRelogin {
            val body = envelope(true)
            if (!create) body.put("tableId", tableId)
            body.put("theName", r.getString("name").trim().take(40))
                .put("dose", dose)
                .put("grandWater", r.optDouble("grandWater", Math.round(water / dose * 10) / 10.0))
                .put("grinderSize", r.getInt("grind").toDouble())
                .put("rpm", r.optInt("rpm", 90))
                .put("cupType", r.optInt("cupType", 3))
                .put("adaptedModel", 1)
                .put("isEnableBypassWater", 2)
                .put("isSetGrinderSize", 1)
                .put("theColor", r.optString("color", "#D4A35F"))
                .put("theSubsetId", 0)
                .put("subSetType", 2)
                .put("appPlace", JSONArray().put(4))
                .put("createTimeStamp", System.currentTimeMillis())
                .put("isShortcuts", 2)
                .put("pourDataJSONStr", pd.toString())
            lastBody = JSONObject(body.toString()).apply { remove("token"); remove("memberId") }.toString()
            val resp = postEncrypted(if (create) "tuRecipeAdd.tuhtml" else "tuRecipeUpdate.tuhtml", body.toString())
            lastResp = resp
            val d = check(resp)
            if (create) d.opt("tableId")?.toString() ?: "" else tableId
        }
    }
}
