"""
Outbound URL Guard & No-Redirect HTTP Helpers (OWASP API7 & API10:2023).
Prevents SSRF attacks targeting cloud metadata, link-local interfaces, embedded credentials,
or unauthorized external hosts while explicitly supporting approved intranet services.
"""

import ipaddress
import socket
import urllib.error
import urllib.parse
import urllib.request
from typing import Optional

BLOCKED_METADATA_HOSTS = {
    "metadata.google.internal",
    "metadata.goog",
    "metadata",
    "instance-data",
}

ALWAYS_BLOCKED_CIDRS = (
    ipaddress.ip_network("169.254.0.0/16"),   # AWS/GCP/Azure link-local metadata IPv4
    ipaddress.ip_network("100.100.100.200/32"),  # Alibaba Cloud metadata
    ipaddress.ip_network("fe80::/10"),        # IPv6 link-local
    ipaddress.ip_network("fd00:ec2::254/128"),  # AWS IMDSv2 IPv6
)


def _is_always_blocked_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if ip_obj.is_link_local or ip_obj.is_unspecified or ip_obj.is_multicast:
        return True
    return any(ip_obj in net for net in ALWAYS_BLOCKED_CIDRS)


def _is_private_or_internal_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    return (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_reserved
        or ip_obj.is_multicast
        or ip_obj.is_unspecified
    )


def _check_ip_obj(
    ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address,
    *,
    allow_private_intranet: bool,
) -> None:
    if _is_always_blocked_ip(ip_obj):
        raise ValueError(f"Outbound URL targets a blocked link-local or cloud metadata IP ({ip_obj}).")
    if not allow_private_intranet and _is_private_or_internal_ip(ip_obj):
        raise ValueError(f"Outbound URL targets a private or loopback IP ({ip_obj}), which is not permitted.")


def validate_outbound_url(
    url: str,
    *,
    allow_private_intranet: bool = False,
    allowed_hosts: Optional[set[str]] = None,
    require_https: bool = False,
) -> str:
    """
    Validate an outbound HTTP(S) URL against SSRF rules.
    Raises ValueError when unsafe or malformed; returns stripped URL otherwise.
    """
    cleaned = (url or "").strip()
    if not cleaned:
        raise ValueError("Outbound URL cannot be empty.")

    parsed = urllib.parse.urlparse(cleaned)
    allowed_schemes = ("https",) if require_https else ("http", "https")
    if parsed.scheme.lower() not in allowed_schemes:
        expected = "https://" if require_https else "http:// or https://"
        raise ValueError(f"Invalid URL scheme '{parsed.scheme}'. Only {expected} is allowed.")

    if parsed.username or parsed.password:
        raise ValueError("Outbound URL must not contain embedded credentials (user:pass@host).")

    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        raise ValueError("Outbound URL must include a valid hostname.")

    if hostname in BLOCKED_METADATA_HOSTS:
        raise ValueError(f"Outbound URL host '{hostname}' is blocked (cloud metadata).")

    if allowed_hosts is not None:
        normalized_allow = {h.strip().lower() for h in allowed_hosts if h and h.strip()}
        if hostname not in normalized_allow:
            raise ValueError(f"Outbound URL host '{hostname}' is not in the allowed host allowlist.")

    if not allow_private_intranet and (hostname == "localhost" or hostname.endswith(".local")):
        raise ValueError(f"Outbound URL host '{hostname}' is not permitted in this environment.")

    # 1. Check literal IP hostname directly
    try:
        literal_ip = ipaddress.ip_address(hostname)
    except ValueError:
        literal_ip = None

    if literal_ip is not None:
        _check_ip_obj(literal_ip, allow_private_intranet=allow_private_intranet)
        return cleaned

    # 2. Best-effort DNS resolution check (gracefully skipped if offline/unresolvable during config save)
    try:
        addr_infos = socket.getaddrinfo(hostname, None)
        for info in addr_infos:
            raw_addr = info[4][0].split("%", 1)[0]
            try:
                resolved_ip = ipaddress.ip_address(raw_addr)
                _check_ip_obj(resolved_ip, allow_private_intranet=allow_private_intranet)
            except ValueError as ip_err:
                if "blocked" in str(ip_err) or "not permitted" in str(ip_err):
                    raise
    except socket.gaierror:
        pass

    return cleaned


class NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Reject HTTP redirects on outbound urllib requests (OWASP API10:2023)."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise urllib.error.HTTPError(
            req.full_url,
            code,
            "HTTP redirects are disabled for outbound requests",
            headers,
            fp,
        )


def build_no_redirect_opener() -> urllib.request.OpenerDirector:
    """Return a urllib opener that rejects all HTTP 3xx redirects."""
    return urllib.request.build_opener(NoRedirectHandler())
