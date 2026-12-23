#!/usr/bin/env python3
"""Find repositories eligible for manual GitHub profile pinning.

GitHub exposes profile pins for reading but does not expose a supported
mutation for changing them. This script therefore never edits pins. It emits
a JSON report for the owner to review in the profile UI.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any

API = "https://api.github.com"
GRAPHQL = "https://api.github.com/graphql"


class GitHubError(RuntimeError):
    pass


def request_json(url: str, token: str, *, method: str = "GET", body: dict[str, Any] | None = None) -> Any:
    payload = None if body is None else json.dumps(body).encode("utf-8")
    request = urllib.request.Request(url, data=payload, method=method)
    request.add_header("Accept", "application/vnd.github+json")
    request.add_header("X-GitHub-Api-Version", "2022-11-28")
    request.add_header("Authorization", f"Bearer {token}")
    if payload is not None:
        request.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise GitHubError(f"GitHub API {exc.code} for {url}: {detail[:500]}") from exc
    except urllib.error.URLError as exc:
        raise GitHubError(f"Could not reach GitHub: {exc.reason}") from exc


def rest(path: str, token: str, *, params: dict[str, str] | None = None) -> Any:
    url = f"{API}{path}"
    if params:
        url += "?" + urllib.parse.urlencode(params)
    return request_json(url, token)


def graphql(query: str, variables: dict[str, Any], token: str) -> dict[str, Any]:
    result = request_json(GRAPHQL, token, method="POST", body={"query": query, "variables": variables})
    if result.get("errors"):
        messages = "; ".join(error.get("message", "unknown GraphQL error") for error in result["errors"])
        raise GitHubError(messages)
    return result["data"]


def pull_request_repositories(username: str, token: str) -> set[str]:
    query = f"type:pr author:{username} is:merged"
    page = 1
    repositories: set[str] = set()
    while page <= 10:
        data = rest("/search/issues", token, params={"q": query, "per_page": "100", "page": str(page)})
        items = data.get("items", [])
        for item in items:
            repository_url = item.get("repository_url", "")
            prefix = f"{API}/repos/"
            if repository_url.startswith(prefix):
                repositories.add(repository_url[len(prefix):])
        if len(items) < 100 or page * 100 >= data.get("total_count", 0):
            break
        page += 1
    return repositories


@dataclass(frozen=True)
class Repository:
    name: str
    node_id: str
    stars: int
    has_pull_request: bool
    manually_approved: bool


def profile_pins(username: str, token: str) -> tuple[list[dict[str, str]], bool]:
    query = """
    query($login: String!) {
      user(login: $login) {
        viewerCanChangePinnedItems
        pinnedItems(first: 6, types: [REPOSITORY]) {
          nodes {
            ... on Repository { id nameWithOwner }
          }
        }
      }
    }
    """
    data = graphql(query, {"login": username}, token)["user"]
    pins = [node for node in data["pinnedItems"]["nodes"] if node and node.get("nameWithOwner")]
    return pins, bool(data.get("viewerCanChangePinnedItems"))


def load_policy(path: str) -> dict[str, Any]:
    with open(path, "r", encoding="utf-8") as handle:
        policy = json.load(handle)
    min_stars = policy.get("min_stars", 1000)
    max_pinned = policy.get("max_pinned", 6)
    if not isinstance(min_stars, int) or min_stars < 0:
        raise ValueError("min_stars must be a non-negative integer")
    if max_pinned != 6:
        raise ValueError("GitHub profile repository pins are limited to 6 in this manager")
    approved = policy.get("approved_repositories", [])
    if not isinstance(approved, list) or not all(isinstance(value, str) for value in approved):
        raise ValueError("approved_repositories must be a list of owner/repository strings")
    return {
        "min_stars": min_stars,
        "max_pinned": max_pinned,
        "require_merged_pull_request": bool(policy.get("require_merged_pull_request", True)),
        "approved_repositories": {value.lower() for value in approved},
    }


def run(username: str, token: str, policy: dict[str, Any]) -> int:
    pins, _can_change = profile_pins(username, token)
    current_names = {pin["nameWithOwner"].lower() for pin in pins}
    pr_repos = pull_request_repositories(username, token)
    pr_names = {name.lower() for name in pr_repos}

    if policy["require_merged_pull_request"] and not pr_repos:
        report = {
            "status": "no_action",
            "reason": "No merged pull-request contribution was found, so no repository is eligible yet.",
            "current_pins": [pin["nameWithOwner"] for pin in pins],
        }
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0

    repositories: list[Repository] = []
    for full_name in sorted(pr_repos or policy["approved_repositories"]):
        repo = rest(f"/repos/{full_name}", token)
        name = repo["full_name"]
        repositories.append(Repository(
            name=name,
            node_id=repo["node_id"],
            stars=int(repo.get("stargazers_count", 0)),
            has_pull_request=name.lower() in pr_names,
            manually_approved=name.lower() in policy["approved_repositories"],
        ))

    eligible = [repo for repo in repositories if (
        (not policy["require_merged_pull_request"] or repo.has_pull_request)
        and (repo.stars > policy["min_stars"] or repo.manually_approved)
        and repo.name.lower() not in current_names
    )]
    eligible.sort(key=lambda repo: (-repo.stars, repo.name.lower()))
    slots = policy["max_pinned"] - len(pins)
    report: dict[str, Any] = {
        "current_pins": [pin["nameWithOwner"] for pin in pins],
        "eligible": [{"repository": repo.name, "stars": repo.stars, "manual": repo.manually_approved} for repo in eligible],
        "available_slots": max(slots, 0),
    }

    if len(eligible) > slots:
        report["status"] = "manual_selection_required"
        report["reason"] = "Eligible repositories exceed the remaining profile slots. Nothing was changed."
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 2
    if not eligible:
        report["status"] = "no_action"
        report["reason"] = "No new repository satisfies the policy."
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0
    report["status"] = "candidates_ready"
    report["reason"] = "Review candidates, then select them manually in GitHub profile settings."
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--username", default=os.environ.get("GITHUB_USERNAME"), help="GitHub profile login")
    parser.add_argument("--token", default=os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN"), help=argparse.SUPPRESS)
    parser.add_argument("--policy", default="pin-policy.json")
    args = parser.parse_args()
    if not args.username:
        parser.error("set GITHUB_USERNAME or pass --username")
    if not args.token:
        parser.error("set GITHUB_TOKEN or GH_TOKEN")
    try:
        return run(args.username, args.token, load_policy(args.policy))
    except (GitHubError, OSError, ValueError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())



