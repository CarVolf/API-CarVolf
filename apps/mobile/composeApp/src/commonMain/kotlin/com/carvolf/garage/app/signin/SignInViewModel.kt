package com.carvolf.garage.app.signin

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.carvolf.garage.shared.api.ApiException
import com.carvolf.garage.shared.auth.AuthRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SignInState(
    val email: String = "",
    val busy: Boolean = false,
    val error: String? = null,
    val emailError: String? = null,
    val passwordError: String? = null,
)

class SignInViewModel(private val auth: AuthRepository) : ViewModel() {
    private val _state = MutableStateFlow(SignInState())
    val state: StateFlow<SignInState> = _state

    /** Held as TextFieldState so the secure field never copies the password into plain Strings it keeps. */
    val password = TextFieldState()

    fun onEmail(value: String) = _state.update { it.copy(email = value, emailError = null, error = null) }
    fun onPasswordChanged() = _state.update { if (it.passwordError == null && it.error == null) it else it.copy(passwordError = null, error = null) }

    fun signIn() {
        val current = _state.value
        if (current.busy) return
        val emailError = if (current.email.isBlank()) "Enter your email." else null
        val passwordError = if (password.text.isEmpty()) "Enter your password." else null
        if (emailError != null || passwordError != null) {
            _state.update { it.copy(emailError = emailError, passwordError = passwordError) }
            return
        }
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            try {
                auth.signIn(current.email, password.text.toString())
                // Signed in: App() switches to the home screen. Don't keep the password in memory.
                password.clearText()
                _state.value = SignInState()
            } catch (e: ApiException) {
                password.clearText()
                _state.update {
                    it.copy(
                        busy = false,
                        error = e.message,
                        emailError = e.fieldErrors["email"]?.firstOrNull(),
                        passwordError = e.fieldErrors["password"]?.firstOrNull(),
                    )
                }
            }
        }
    }
}
