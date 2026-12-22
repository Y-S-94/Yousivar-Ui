package com.yousivar.omega

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

class SessionStorage(context: Context) {
    private val masterKey = MasterKey.Builder(context)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build()

    private val preferences = EncryptedSharedPreferences.create(
        context,
        "yousivar_secure_session",
        masterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )

    fun getToken(): String? = preferences.getString("access_token", null)
    fun getExpiresAt(): String? = preferences.getString("expires_at", null)
    fun getBaseUrl(): String = preferences.getString("base_url", "http://10.0.2.2:8080/")!!

    fun saveSession(auth: AuthResponse) {
        preferences.edit()
            .putString("access_token", auth.accessToken)
            .putString("expires_at", auth.expiresAt)
            .putString("user_id", auth.user.id)
            .putString("user_email", auth.user.email)
            .apply()
    }

    fun setBaseUrl(baseUrl: String) {
        preferences.edit().putString("base_url", AppUtilities.normalizeBaseUrl(baseUrl)).apply()
    }

    fun clearSession() = preferences.edit()
        .remove("access_token")
        .remove("expires_at")
        .remove("user_id")
        .remove("user_email")
        .apply()
}
