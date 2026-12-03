package com.carvolf.garage.shared.auth

import com.carvolf.garage.shared.api.ApiClient
import com.carvolf.garage.shared.api.ApiException
import com.carvolf.garage.shared.api.Me

/** Sign-in, sign-out and the current person. The token itself stays in [SessionStore]. */
class AuthRepository(private val api: ApiClient, private val session: SessionStore) {
    val signedIn = session.signedIn

    suspend fun signIn(email: String, password: String) {
        val result = api.signIn(email.trim(), password)
        session.clear()
        session.saveToken(result.token)
    }

    suspend fun me(): Me = api.me()

    suspend fun switchGarage(garageId: String): Me {
        session.selectGarage(garageId, branchId = null)
        return api.me()
    }

    suspend fun switchBranch(branchId: String): Me {
        session.selectGarage(session.garageId(), branchId)
        return api.me()
    }

    /** Ends the session on the server when it can; forgets it on the device either way. */
    suspend fun signOut() {
        try {
            api.signOut()
        } catch (_: ApiException) {
            // Offline or already expired: the token is dropped locally below, and it expires on the server.
        } finally {
            session.clear()
        }
    }
}
