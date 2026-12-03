package com.carvolf.garage.shared.api

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

/** Success body: { "data": ..., "message"?: "..." }. */
@Serializable
internal data class Envelope<T>(val data: T, val message: String? = null)

/** Failure body: { "error": { "code", "message", "fieldErrors"? } }. */
@Serializable
internal data class ErrorEnvelope(val error: ErrorBody)

@Serializable
internal data class ErrorBody(
    val code: String,
    val message: String,
    val fieldErrors: Map<String, List<String>> = emptyMap(),
)

@Serializable
data class SignInRequest(val email: String, val password: String)

@Serializable
data class SignInResponse(val token: String, val expiresAt: String? = null, val user: User)

@Serializable
data class User(val id: String, val name: String, val email: String)

@Serializable
data class Membership(val garageId: String, val garageName: String, val garageCode: String)

@Serializable
data class Garage(val id: String, val name: String, val code: String, val status: String)

@Serializable
data class Branch(val id: String, val name: String, val code: String, val isPrimary: Boolean = false)

@Serializable
data class Staff(val id: String, val name: String, val roleKey: String? = null, val roleName: String? = null)

/** GET /api/v1/me. `access` is kept as raw JSON until screens need it (it mirrors can() on the web). */
@Serializable
data class Me(
    val user: User,
    val memberships: List<Membership> = emptyList(),
    val garage: Garage? = null,
    val branch: Branch? = null,
    val branches: List<Branch> = emptyList(),
    val staff: Staff? = null,
    val access: JsonObject? = null,
)
