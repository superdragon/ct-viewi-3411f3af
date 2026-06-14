<?php

namespace Tests\Unit;

use Tests\Support\UnitTester;
use Viewi\Router\RouteItem;
use Viewi\Router\Router;

class RouterTest extends \Codeception\Test\Unit
{
    protected UnitTester $tester;
    protected Router $router;

    protected function _before()
    {
        $this->router = new Router();
    }

    public function testResolveSimpleRoute()
    {
        $this->router->register('get', '/', 'HomePage');
        $this->router->register('get', '/about', 'AboutPage');

        $match = $this->router->resolve('/', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('HomePage', $match['item']->action);
        $this->assertEmpty($match['params']);

        $match = $this->router->resolve('/about', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('AboutPage', $match['item']->action);
    }

    public function testResolveParameterizedRoute()
    {
        $this->router->register('get', '/blog/{id}', 'BlogPage');

        $match = $this->router->resolve('/blog/42', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('BlogPage', $match['item']->action);
        $this->assertEquals('42', $match['params']['id']);
    }

    public function testResolveMultipleParameters()
    {
        $this->router->register('get', '/user/{userId}/post/{postId}', 'PostPage');

        $match = $this->router->resolve('/user/5/post/99', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('PostPage', $match['item']->action);
        $this->assertEquals('5', $match['params']['userId']);
        $this->assertEquals('99', $match['params']['postId']);
    }

    public function testResolveDoesNotMutateWheres()
    {
        // Register a route with inline regex constraint
        $this->router->register('get', '/item/{id<\d+>}', 'ItemPage');

        // Get the route item to check its wheres before resolve
        $routes = $this->router->getRoutes();
        $routeItem = $routes[0];
        $wheresBefore = $routeItem->wheres;

        // Resolve the route
        $match = $this->router->resolve('/item/123', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('123', $match['params']['id']);

        // The route item's wheres should NOT have been mutated
        $this->assertEquals($wheresBefore, $routeItem->wheres, 'resolve() must not mutate routeItem.wheres');

        // Resolve again to verify idempotency
        $match2 = $this->router->resolve('/item/456', 'get');
        $this->assertNotNull($match2);
        $this->assertEquals('456', $match2['params']['id']);
        $this->assertEquals($wheresBefore, $routeItem->wheres, 'Second resolve() must not mutate routeItem.wheres either');
    }

    public function testResolveReturnsNullForUnmatched()
    {
        $this->router->register('get', '/home', 'HomePage');

        $match = $this->router->resolve('/nonexistent', 'get');
        $this->assertNull($match);
    }

    public function testResolveOptionalParameter()
    {
        $this->router->register('get', '/blog/{slug?}', 'BlogPage');

        // With parameter
        $match = $this->router->resolve('/blog/hello-world', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('hello-world', $match['params']['slug']);

        // Without parameter
        $match = $this->router->resolve('/blog', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('BlogPage', $match['item']->action);
    }

    public function testResolveWildcard()
    {
        $this->router->register('get', '/files/*', 'FilePage');

        $match = $this->router->resolve('/files/path/to/file.txt', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('FilePage', $match['item']->action);
    }

    public function testMethodFiltering()
    {
        $this->router->register('get', '/api/data', 'GetData');
        $this->router->register('post', '/api/data', 'PostData');

        $match = $this->router->resolve('/api/data', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('GetData', $match['item']->action);

        $match = $this->router->resolve('/api/data', 'post');
        $this->assertNotNull($match);
        $this->assertEquals('PostData', $match['item']->action);

        $match = $this->router->resolve('/api/data', 'delete');
        $this->assertNull($match);
    }

    public function testWildcardMethod()
    {
        $this->router->register('*', '/api/any', 'AnyMethod');

        $match = $this->router->resolve('/api/any', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('AnyMethod', $match['item']->action);

        $match = $this->router->resolve('/api/any', 'post');
        $this->assertNotNull($match);
        $this->assertEquals('AnyMethod', $match['item']->action);
    }

    public function testWhereConstraint()
    {
        $this->router->register('get', '/user/{id}', 'UserPage')
            ->where('id', '\d+');

        $match = $this->router->resolve('/user/42', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('42', $match['params']['id']);

        $match = $this->router->resolve('/user/abc', 'get');
        $this->assertNull($match);
    }

    public function testSectionPrefix()
    {
        $this->router->section('/admin', function (Router $router) {
            $router->register('get', '/dashboard', 'AdminDashboard');
            $router->register('get', '/users', 'AdminUsers');
        });

        $match = $this->router->resolve('/admin/dashboard', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('AdminDashboard', $match['item']->action);

        $match = $this->router->resolve('/admin/users', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('AdminUsers', $match['item']->action);

        $match = $this->router->resolve('/dashboard', 'get');
        $this->assertNull($match);
    }

    public function testResolveEmptyUrl()
    {
        $this->router->register('get', '/', 'HomePage');

        $match = $this->router->resolve('', 'get');
        $this->assertNotNull($match);
        $this->assertEquals('HomePage', $match['item']->action);
    }
}
