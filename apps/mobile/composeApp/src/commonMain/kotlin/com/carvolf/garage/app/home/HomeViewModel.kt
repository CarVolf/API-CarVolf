package com.carvolf.garage.app.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.carvolf.garage.shared.api.ApiException
import com.carvolf.garage.shared.api.Me
import com.carvolf.garage.shared.auth.AuthRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

sealed interface HomeState {
    data object Loading : HomeState
    data class Ready(val me: Me) : HomeState
    data class Failed(val message: String) : HomeState
}

class HomeViewModel(private val auth: AuthRepository) : ViewModel() {
    private val _state = MutableStateFlow<HomeState>(HomeState.Loading)
    val state: StateFlow<HomeState> = _state

    init {
        load()
    }

    fun load() = run { auth.me() }

    fun switchGarage(garageId: String) = run { auth.switchGarage(garageId) }

    fun switchBranch(branchId: String) = run { auth.switchBranch(branchId) }

    fun signOut() {
        viewModelScope.launch { auth.signOut() }
    }

    private fun run(block: suspend () -> Me) {
        _state.value = HomeState.Loading
        viewModelScope.launch {
            _state.value = try {
                HomeState.Ready(block())
            } catch (e: ApiException) {
                HomeState.Failed(e.message)
            }
        }
    }
}
