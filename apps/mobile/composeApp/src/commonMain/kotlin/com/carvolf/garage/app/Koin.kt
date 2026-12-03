package com.carvolf.garage.app

import com.carvolf.garage.app.home.HomeViewModel
import com.carvolf.garage.app.signin.SignInViewModel
import com.carvolf.garage.shared.api.ApiClient
import com.carvolf.garage.shared.api.ApiConfig
import com.carvolf.garage.shared.auth.AuthRepository
import com.carvolf.garage.shared.auth.SessionStore
import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

/** Everything the screens need. The platform supplies [ApiConfig] and [SessionStore]. */
fun appModule(config: ApiConfig, session: SessionStore) = module {
    single { config }
    single { session }
    single { ApiClient(get(), get()) }
    single { AuthRepository(get(), get()) }
    viewModelOf(::SignInViewModel)
    viewModelOf(::HomeViewModel)
}
