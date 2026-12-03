package com.carvolf.garage.shared.api

/**
 * A request that didn't succeed. [code] is the API's error code (docs/architecture/mobile-api-v1.md,
 * section 4), or "network" / "unexpected" when no API answer arrived. [message] is safe to show.
 */
class ApiException(
    val status: Int,
    val code: String,
    override val message: String,
    val fieldErrors: Map<String, List<String>> = emptyMap(),
) : Exception(message) {
    val isUnauthorized: Boolean get() = status == 401

    companion object {
        const val NETWORK = "network"
        const val UNEXPECTED = "unexpected"
    }
}
