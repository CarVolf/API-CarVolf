package com.carvolf.garage.app

import androidx.compose.ui.window.ComposeUIViewController

/** Entry point for the iOS app (iosApp, not created yet: it needs Xcode). Swift starts Koin with appModule() first. */
fun MainViewController() = ComposeUIViewController { App() }
