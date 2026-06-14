<?php


namespace Tests\Unit;

use Tests\Support\UnitTester;
use Viewi\Router\Router;

class RouterTest extends \Codeception\Test\Unit
{
    protected UnitTester $tester;
    protected Router $router;

    protected function _before()
    {
        $this->router = new Router();
    }

    // tests
    public function testResolvesStaticRoute()
    {
        $this->router->get('/', 'HomePage');
        $this->router->get('/about', 'AboutPage');

        $result = $this->router->resolve('/about');
        $this->assertNotNull($result);
        $this->assertEquals('AboutPage', $result['item']->action);
        $this->assertEquals([], $result['params']);
    }

    public function testResolvesEmptyUrlAsRoot()
    {
        $this->router->get('/', 'HomePage');

        $result = $this->router->resolve('');
        $this->assertNotNull($result);
        $this->assertEquals('HomePage', $result['item']->action);
    }

    public function testReturnsNullForUnknownRoute()
    {
        $this->router->get('/', 'HomePage');

        $this->assertNull($this->router->resolve('/does-not-exist'));
    }

    public function testExtractsRouteParameters()
    {
        $this->router->get('/users/{id}', 'UserPage');

        $result = $this->router->resolve('/users/42');
        $this->assertNotNull($result);
        $this->assertEquals('UserPage', $result['item']->action);
        $this->assertEquals(['id' => '42'], $result['params']);
    }

    public function testOptionalParameter()
    {
        $this->router->get('/posts/{slug?}', 'PostPage');

        $with = $this->router->resolve('/posts/hello');
        $this->assertNotNull($with);
        $this->assertEquals(['slug' => 'hello'], $with['params']);

        // The optional segment may be omitted and the route still matches.
        $without = $this->router->resolve('/posts');
        $this->assertNotNull($without);
        $this->assertEquals('PostPage', $without['item']->action);
        $this->assertNull($without['params']['slug']);
    }

    public function testMatchesByHttpMethod()
    {
        $this->router->post('/submit', 'SubmitHandler');

        // A POST-only route must not resolve for GET.
        $this->assertNull($this->router->resolve('/submit'));
        $this->assertNull($this->router->resolve('/submit', 'get'));

        $result = $this->router->resolve('/submit', 'post');
        $this->assertNotNull($result);
        $this->assertEquals('SubmitHandler', $result['item']->action);
    }

    public function testWildcardMethodMatchesAnyMethod()
    {
        // `all` registers method '*', which matches every HTTP method.
        $this->router->all('/any', 'AnyHandler');

        foreach (['get', 'post', 'put', 'delete', 'patch'] as $method) {
            $result = $this->router->resolve('/any', $method);
            $this->assertNotNull($result, "expected '/any' to resolve for {$method}");
            $this->assertEquals('AnyHandler', $result['item']->action);
        }
    }

    public function testWildcardUrlMatchesDeepPath()
    {
        $this->router->all('/blog/*', 'BlogCatchAll');

        $result = $this->router->resolve('/blog/2024/march/post');
        $this->assertNotNull($result);
        $this->assertEquals('BlogCatchAll', $result['item']->action);
    }

    public function testRegexConstraintRejectsNonMatching()
    {
        $this->router->get('/n/{id}', 'NumberPage')->where('id', '^[0-9]+$');

        $ok = $this->router->resolve('/n/123');
        $this->assertNotNull($ok);
        $this->assertEquals(['id' => '123'], $ok['params']);

        // Non-numeric id violates the constraint and must not resolve.
        $this->assertNull($this->router->resolve('/n/abc'));
    }
}
