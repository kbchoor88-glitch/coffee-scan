plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    buildFeatures { buildConfig = true }
    namespace = "com.hussain.coffeescan"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.hussain.coffeescan"
        minSdk = 26
        targetSdk = 35
        versionCode = (project.findProperty("buildNumber") as String?)?.toInt() ?: 1
        versionName = "build-" + ((project.findProperty("buildNumber") as String?) ?: "dev")
    }
    signingConfigs {
        getByName("debug") {
            storeFile = file("coffeescan.keystore")
            storePassword = "coffeescan"
            keyAlias = "coffeescan"
            keyPassword = "coffeescan"
        }
    }
    buildTypes {
        release { isMinifyEnabled = false }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.exifinterface:exifinterface:1.3.7")
    implementation("com.google.mlkit:text-recognition:16.0.1")
}
