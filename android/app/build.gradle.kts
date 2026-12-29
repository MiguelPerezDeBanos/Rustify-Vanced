plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Phones ship arm64-v8a. Use -Prustify.abi=x86_64 to build for the desktop emulator.
val targetAbi = providers.gradleProperty("rustify.abi").getOrElse("arm64-v8a")

val ksPath = System.getenv("RUSTIFY_KEYSTORE_PATH")
val ksPassword = System.getenv("RUSTIFY_KEYSTORE_PASSWORD")
val ksAlias = System.getenv("RUSTIFY_KEY_ALIAS")
val ksKeyPassword = System.getenv("RUSTIFY_KEY_PASSWORD")
val hasReleaseKeystore = !ksPath.isNullOrBlank() &&
    !ksPassword.isNullOrBlank() &&
    !ksAlias.isNullOrBlank() &&
    !ksKeyPassword.isNullOrBlank() &&
    file(ksPath).exists()

android {
    namespace = "com.rustify.app"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.rustify.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 18
        versionName = "3.5.0"

        ndk {
            abiFilters += listOf(targetAbi)
        }
    }

    signingConfigs {
        if (hasReleaseKeystore) {
            create("release") {
                storeFile = file(ksPath!!)
                storePassword = ksPassword
                keyAlias = ksAlias
                keyPassword = ksKeyPassword
            }
        }
    }

    buildTypes {
        release {
            // R8 makes Compose noticeably smoother; GeckoView is kept whole in proguard-rules.pro.
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = if (hasReleaseKeystore) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
        }
        debug {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        jniLibs {
            useLegacyPackaging = true
        }
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.10.01")
    implementation(composeBom)

    implementation("org.mozilla.geckoview:geckoview-$targetAbi:150.0.20260511200624")
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.6")

    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")

    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
