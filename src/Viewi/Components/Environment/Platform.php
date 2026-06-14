<?php

namespace Viewi\Components\Environment;

use Viewi\App;
use Viewi\Builder\Attributes\CustomJs;
use Viewi\DI\Singleton;
use Viewi\Engine;

// src/js/modules/package/platform/platform.ts

#[Singleton]
#[CustomJs]
class Platform
{
    public bool $browser = false;
    public bool $server = true;
    public array $httpState = [];
    public array $runtimeState = [];

    public function __construct(private App $appInstance, private Engine $engine) {}

    public function getConfig()
    {
        return $this->appInstance->getPublicConfig();
    }

    public function redirect(string $url)
    {
        $response = $this->engine->getResponse();
        $response->headers['Location'] = $url;
    }

    public function navigateBack()
    {
        // only client-side
    }

    public function getCurrentUrl(): ?string
    {
        return $this->engine->getRequest()?->url;
    }

    public function setResponseStatus(int $status): void
    {
        $this->engine->getResponse()->status = $status;
    }

    public function getCurrentUrlPath(): ?string
    {
        return explode('?', $this->engine->getRequest()?->url)[0];
    }

    public function getQueryParams()
    {
        return $this->engine->getRequest()?->getQueryParams();
    }

    public function onUrlUpdate($callback)
    {
        $callback();
    }

    // Recoverable navigation error channel. Server-side rendering has no client
    // error UI, so this is a no-op; paired with the client for the JS contract.
    public function onNavigationError($callback)
    {
        // only client-side
    }

    // Replay the last navigation. Client-side only; no-op during SSR.
    public function retry()
    {
        // only client-side
    }

    // SPA navigation payload. On the server this reflects the current request so
    // non-GET form handlers read the same { method, body, query } shape as the client.
    public function getNavigationData()
    {
        $request = $this->engine->getRequest();
        return [
            'method' => $request?->method,
            'body' => $request?->body,
            'query' => $request?->getQueryParams(),
        ];
    }

    // server-side only
    public function app()
    {
        return $this->appInstance;
    }

    // server-side only
    public function engine()
    {
        return $this->engine;
    }
}
