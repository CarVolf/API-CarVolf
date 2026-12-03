package com.carvolf.garage.shared

import com.carvolf.garage.shared.api.ApiClient
import com.carvolf.garage.shared.api.ApiConfig
import com.carvolf.garage.shared.api.ApiException
import com.carvolf.garage.shared.auth.InMemorySessionStore
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class ApiClientTest {
    private val jsonHeaders = headersOf(HttpHeaders.ContentType, "application/json")

    @Test
    fun sendsTokenGarageAndBranchAndReadsMe() = runTest {
        val session = InMemorySessionStore().apply {
            saveToken("tok.sig")
            selectGarage("g1", "b1")
        }
        val engine = MockEngine { request ->
            assertEquals("/api/v1/me", request.url.encodedPath)
            assertEquals("Bearer tok.sig", request.headers[HttpHeaders.Authorization])
            assertEquals("g1", request.headers[ApiClient.GARAGE_HEADER])
            assertEquals("b1", request.headers[ApiClient.BRANCH_HEADER])
            assertNull(request.headers["x-vercel-protection-bypass"])
            respond(
                """{"data":{"user":{"id":"u1","name":"Ravi Kumar","email":"ravi@example.in"},"memberships":[],"garage":null,"branch":null,"branches":[],"staff":null,"access":null}}""",
                HttpStatusCode.OK,
                jsonHeaders,
            )
        }
        val me = ApiClient(ApiConfig("https://garage.example"), session, engine).me()
        assertEquals("Ravi Kumar", me.user.name)
    }

    @Test
    fun signInReturnsTheTokenAndSendsNoBearer() = runTest {
        val engine = MockEngine { request ->
            assertNull(request.headers[HttpHeaders.Authorization])
            assertEquals("secret", request.headers["x-vercel-protection-bypass"])
            respond("""{"data":{"token":"t.s","expiresAt":null,"user":{"id":"u1","name":"A","email":"a@b.in"}}}""", HttpStatusCode.OK, jsonHeaders)
        }
        val result = ApiClient(ApiConfig("https://garage.example/", vercelBypass = "secret"), InMemorySessionStore(), engine).signIn("a@b.in", "pw")
        assertEquals("t.s", result.token)
    }

    @Test
    fun mapsTheErrorEnvelope() = runTest {
        val engine = MockEngine {
            respond("""{"error":{"code":"validation_failed","message":"Check the highlighted fields.","fieldErrors":{"email":["Enter an email."]}}}""", HttpStatusCode.UnprocessableEntity, jsonHeaders)
        }
        val e = assertFailsWith<ApiException> { ApiClient(ApiConfig("https://garage.example"), InMemorySessionStore(), engine).signIn("", "") }
        assertEquals(422, e.status)
        assertEquals("validation_failed", e.code)
        assertEquals(listOf("Enter an email."), e.fieldErrors["email"])
    }

    @Test
    fun unauthorizedClearsTheSession() = runTest {
        val session = InMemorySessionStore().apply { saveToken("old.sig") }
        val engine = MockEngine { respond("""{"error":{"code":"unauthorized","message":"Sign in again."}}""", HttpStatusCode.Unauthorized, jsonHeaders) }
        assertFailsWith<ApiException> { ApiClient(ApiConfig("https://garage.example"), session, engine).me() }
        assertFalse(session.signedIn.value)
        assertNull(session.token())
    }

    @Test
    fun nonApiAnswerBecomesAReadableError() = runTest {
        val session = InMemorySessionStore().apply { saveToken("t.s") }
        val engine = MockEngine { respond("<html>Protected deployment</html>", HttpStatusCode.Forbidden) }
        val e = assertFailsWith<ApiException> { ApiClient(ApiConfig("https://garage.example"), session, engine).me() }
        assertEquals(ApiException.UNEXPECTED, e.code)
        assertTrue(session.signedIn.value)
    }
}
