package com.carvolf.garage.android

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.content.SharedPreferences
import com.carvolf.garage.shared.auth.SessionStore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * The session token, encrypted with an AES-GCM key that never leaves the Android Keystore. If the key
 * is gone (app data restored elsewhere, key invalidated) the token can't be read and the person signs
 * in again. Garage and branch ids aren't secret and are stored as they are.
 */
class KeystoreSessionStore(context: Context) : SessionStore {
    private val prefs = context.getSharedPreferences("carvolf_session", Context.MODE_PRIVATE)
    private val state = MutableStateFlow(readToken() != null)
    override val signedIn: StateFlow<Boolean> = state

    override fun token(): String? = readToken()
    override fun garageId(): String? = prefs.getString(GARAGE, null)
    override fun branchId(): String? = prefs.getString(BRANCH, null)

    override fun saveToken(token: String) {
        val cipher = Cipher.getInstance(TRANSFORMATION).apply { init(Cipher.ENCRYPT_MODE, key()) }
        val sealed = cipher.doFinal(token.toByteArray(Charsets.UTF_8))
        prefs.edit {
            putString(TOKEN, Base64.encodeToString(sealed, Base64.NO_WRAP))
            putString(TOKEN_IV, Base64.encodeToString(cipher.iv, Base64.NO_WRAP))
        }
        state.value = true
    }

    override fun selectGarage(garageId: String?, branchId: String?) {
        prefs.edit {
            putString(GARAGE, garageId)
            putString(BRANCH, branchId)
        }
    }

    override fun clear() {
        prefs.edit { clear() }
        state.value = false
    }

    private fun readToken(): String? {
        val sealed = prefs.getString(TOKEN, null) ?: return null
        val iv = prefs.getString(TOKEN_IV, null) ?: return null
        return try {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)))
            String(cipher.doFinal(Base64.decode(sealed, Base64.NO_WRAP)), Charsets.UTF_8)
        } catch (e: Exception) {
            prefs.edit { clear() }
            null
        }
    }

    private fun key(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        (keyStore.getKey(KEY_ALIAS, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE).apply {
            init(
                KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build(),
            )
        }.generateKey()
    }

    private companion object {
        const val ANDROID_KEYSTORE = "AndroidKeyStore"
        const val KEY_ALIAS = "carvolf_session_key"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val TOKEN = "token"
        const val TOKEN_IV = "token_iv"
        const val GARAGE = "garage_id"
        const val BRANCH = "branch_id"
    }
}

private inline fun SharedPreferences.edit(block: SharedPreferences.Editor.() -> Unit) {
    edit().apply(block).apply()
}
