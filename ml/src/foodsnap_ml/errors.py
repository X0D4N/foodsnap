class FoodSnapMLError(Exception):
    """Base class for Member 2 errors."""


class ConfigError(FoodSnapMLError):
    """Configuration is missing or invalid. Raised before any network call."""


class TransportError(FoodSnapMLError):
    """A provider call failed at the network or HTTP level. The message never contains secrets."""
