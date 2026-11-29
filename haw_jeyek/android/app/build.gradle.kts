import java.util.Properties

plugins {
    id("com.android.application")
    id("kotlin-android")
    id("dev.flutter.flutter-gradle-plugin")
    id("com.google.gms.google-services")
}

val keystoreProperties = Properties()
val keystorePropertiesFile = rootProject.file("key.properties")
if (keystorePropertiesFile.exists()) {
    keystorePropertiesFile.inputStream().use(keystoreProperties::load)
}
val releaseKeystoreFile = keystoreProperties.getProperty("storeFile")
    ?.let { rootProject.file(it) }

val mapsApiKey = providers.environmentVariable("GOOGLE_MAPS_API_KEY")
    .orElse(providers.gradleProperty("GOOGLE_MAPS_API_KEY"))
    .orNull
    .orEmpty()
val apiBaseUrl = providers.environmentVariable("API_BASE_URL")
    .orElse(providers.gradleProperty("API_BASE_URL"))
    .orNull
    .orEmpty()

android {
    namespace = "com.hawjeyek.app.haw_jeyek"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
        isCoreLibraryDesugaringEnabled = true   // ✅ AJOUTÉ
    }

    kotlinOptions {
        jvmTarget = JavaVersion.VERSION_17.toString()
    }

    defaultConfig {
        applicationId = "com.hawjeyek.app.haw_jeyek"
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
        manifestPlaceholders["GOOGLE_MAPS_API_KEY"] = mapsApiKey
    }

    signingConfigs {
        create("release") {
            keyAlias = keystoreProperties.getProperty("keyAlias")
            keyPassword = keystoreProperties.getProperty("keyPassword")
            storeFile = releaseKeystoreFile
            storePassword = keystoreProperties.getProperty("storePassword")
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("release")
        }
    }
}

tasks.configureEach {
    if (name == "preReleaseBuild") {
        doFirst {
            if (mapsApiKey.isBlank()) {
                throw GradleException("Set GOOGLE_MAPS_API_KEY before building a release.")
            }
            if (!apiBaseUrl.startsWith("https://")) {
                throw GradleException("Set API_BASE_URL to the production HTTPS API endpoint.")
            }
            if (
                !keystorePropertiesFile.isFile ||
                listOf("keyAlias", "keyPassword", "storeFile", "storePassword")
                    .any { keystoreProperties.getProperty(it).isNullOrBlank() } ||
                releaseKeystoreFile?.isFile != true
            ) {
                throw GradleException(
                    "Configure android/key.properties with a valid release keystore before building a release."
                )
            }
        }
    }
}

flutter {
    source = "../.."
}

// ✅ AJOUTÉ — Bloc dependencies pour le desugaring
dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")
}