package com.carvolf.garage.shared.auth

import kotlinx.coroutines.flow.StateFlow

/**
 * Where the session token and the chosen garage and branch live. Platform code implements it:
 * Android encrypts with a Keystore key (androidApp), iOS will use the Keychain. Never plain storage.
 */
interface SessionStore {
    /** True while a token is stored. Turns false on sign-out or when the server answers 401. */
    val signedIn: StateFlow<Boolean>

    fun token(): String?
    fun garageId(): String?
    fun branchId(): String?

    fun saveToken(token: String)
    fun selectGarage(garageId: String?, branchId: String? = null)

    /** Forgets the token, garage and branch. */
    fun clear()
}

/** In-memory store for tests and previews. */
class InMemorySessionStore : SessionStore {
    private val state = kotlinx.coroutines.flow.MutableStateFlow(false)
    override val signedIn: StateFlow<Boolean> = state
    private var token: String? = null
    private var garage: String? = null
    private var branch: String? = null

    override fun token() = token
    override fun garageId() = garage
    override fun branchId() = branch
    override fun saveToken(token: String) {
        this.token = token
        state.value = true
    }
    override fun selectGarage(garageId: String?, branchId: String?) {
        garage = garageId
        branch = branchId
    }
    override fun clear() {
        token = null
        garage = null
        branch = null
        state.value = false
    }
}
