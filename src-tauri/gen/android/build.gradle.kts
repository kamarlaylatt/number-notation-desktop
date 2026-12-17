buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        classpath("com.android.tools.build:gradle:8.11.0")
        classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:1.9.25")
    }
}

allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

tasks.register("clean").configure {
    delete("build")
}


// tauri-plugin-sharekit declares compileSdk = 37, but this machine/SDK only
// provides the 37.0 preview platform which AGP 8.11 cannot resolve. The plugin
// doesn't use API-37-only features, so compile it against 36 like the app.
subprojects {
    if (name == "tauri-plugin-sharekit") {
        afterEvaluate {
            extensions.configure<com.android.build.gradle.LibraryExtension> {
                compileSdk = 36
            }
        }
    }
}
