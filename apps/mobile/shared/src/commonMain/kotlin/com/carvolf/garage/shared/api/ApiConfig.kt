package com.carvolf.garage.shared.api

/**
 * Where the app talks to. The Android app builds this from BuildConfig (androidApp/build.gradle.kts).
 *
 * @property baseUrl the garage app's origin, e.g. https://garage.carvolf.com, with no trailing slash.
 * @property vercelBypass the staging Protection Bypass secret; debug builds only, empty otherwise.
 */
data class ApiConfig(
    val baseUrl: String,
    val vercelBypass: String = "",
    val userAgent: String = "CarVolfMobile",
)
