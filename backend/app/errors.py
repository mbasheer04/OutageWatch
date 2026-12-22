"""Domain errors raised by services, mapped to HTTP responses in main.py.

Services don't know about HTTP; the API layer decides the status codes.
"""


class DomainError(Exception):
    status_code = 400

    def __init__(self, message: str, headers: dict[str, str] | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.headers = headers


class OutageNotFound(DomainError):
    status_code = 404


class OutageAlreadyRestored(DomainError):
    status_code = 409


class TooFarFromOutage(DomainError):
    status_code = 422


class RateLimited(DomainError):
    status_code = 429

    def __init__(self, message: str, retry_after_s: int) -> None:
        super().__init__(message, headers={"Retry-After": str(retry_after_s)})
