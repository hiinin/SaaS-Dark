from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "SaaS Dark Processing API"
    environment: str = "development"
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    fastapi_internal_secret: str = ""
    redis_url: str = ""
    openai_api_key: str = ""
    elevenlabs_api_key: str = ""
    pexels_api_key: str = ""
    media_temp_dir: str = "/tmp/saas-dark-render"


settings = Settings()
