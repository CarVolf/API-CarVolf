package com.carvolf.garage.shared.api

import com.carvolf.garage.shared.auth.SessionStore
import io.ktor.client.HttpClient
import io.ktor.client.HttpClientConfig
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.plugins.defaultRequest
import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json

/**
 * The /api/v1 client. Every call sends the bearer token and the chosen garage and branch
 * (X-CarVolf-Garage / X-CarVolf-Branch); the server checks each against the person's memberships.
 * A 401 clears the stored session, which sends the app back to sign-in.
 */
class ApiClient(
    private val config: ApiConfig,
    private val session: SessionStore,
    engine: HttpClientEngine? = null,
) {
    val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
    }

    private val http: HttpClient = engine?.let { HttpClient(it) { setUp() } } ?: HttpClient { setUp() }

    private fun HttpClientConfig<*>.setUp() {
        expectSuccess = false
        install(ContentNegotiation) { json(json) }
        install(HttpTimeout) {
            connectTimeoutMillis = 15_000
            requestTimeoutMillis = 30_000
        }
        defaultRequest {
            url(config.baseUrl.trimEnd('/') + "/")
            header(HttpHeaders.UserAgent, config.userAgent)
            if (config.vercelBypass.isNotBlank()) header("x-vercel-protection-bypass", config.vercelBypass)
        }
    }

    suspend fun signIn(email: String, password: String): SignInResponse =
        call(SignInResponse.serializer(), authenticated = false) {
            http.post("api/v1/auth/sign-in") {
                contentType(ContentType.Application.Json)
                setBody(SignInRequest(email, password))
            }
        }

    suspend fun signOut() {
        call(kotlinx.serialization.json.JsonElement.serializer(), authenticated = true) {
            http.post("api/v1/auth/sign-out") { withSession() }
        }
    }

    suspend fun me(): Me = call(Me.serializer(), authenticated = true) {
        http.get("api/v1/me") { withSession() }
    }

    private fun HttpRequestBuilder.withSession() {
        session.token()?.let { bearerAuth(it) }
        session.garageId()?.let { header(GARAGE_HEADER, it) }
        session.branchId()?.let { header(BRANCH_HEADER, it) }
    }

    private suspend fun <T> call(
        serializer: KSerializer<T>,
        authenticated: Boolean,
        request: suspend () -> HttpResponse,
    ): T {
        val response = try {
            request()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            throw ApiException(0, ApiException.NETWORK, "Can't reach CarVolf. Check the connection and try again.")
        }
        val text = response.bodyAsText()
        if (response.status.isSuccess()) {
            return try {
                json.decodeFromString(Envelope.serializer(serializer), text).data
            } catch (e: SerializationException) {
                throw ApiException(response.status.value, ApiException.UNEXPECTED, "The server sent an answer the app can't read. Update the app.")
            }
        }
        val error = try {
            json.decodeFromString(ErrorEnvelope.serializer(), text).error
        } catch (e: SerializationException) {
            null
        }
        if (authenticated && response.status.value == 401) session.clear()
        throw ApiException(
            status = response.status.value,
            code = error?.code ?: ApiException.UNEXPECTED,
            message = error?.message ?: "The server answered ${response.status.value}. Try again in a minute.",
            fieldErrors = error?.fieldErrors ?: emptyMap(),
        )
    }

    companion object {
        const val GARAGE_HEADER = "X-CarVolf-Garage"
        const val BRANCH_HEADER = "X-CarVolf-Branch"
    }
}
