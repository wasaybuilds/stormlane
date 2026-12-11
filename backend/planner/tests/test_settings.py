from stormlane.settings import cache_config


def test_cache_is_in_memory_without_a_redis_url() -> None:
    assert "LocMemCache" in str(cache_config("")["default"]["BACKEND"])


def test_cache_uses_redis_when_a_url_is_set() -> None:
    config = cache_config("redis://cache:6379/0")["default"]
    assert "RedisCache" in str(config["BACKEND"])
    assert config["LOCATION"] == "redis://cache:6379/0"
