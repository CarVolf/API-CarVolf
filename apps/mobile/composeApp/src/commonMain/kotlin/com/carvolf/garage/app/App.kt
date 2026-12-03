package com.carvolf.garage.app

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.carvolf.garage.app.home.HomeScreen
import com.carvolf.garage.app.signin.SignInScreen
import com.carvolf.garage.app.ui.CarVolfTheme
import com.carvolf.garage.shared.auth.AuthRepository
import org.koin.compose.koinInject

/** Root: sign-in until a session exists, then the home screen. A 401 anywhere returns here. */
@Composable
fun App() {
    CarVolfTheme {
        val auth = koinInject<AuthRepository>()
        val signedIn by auth.signedIn.collectAsStateWithLifecycle()
        if (signedIn) HomeScreen() else SignInScreen()
    }
}
