<?php

declare(strict_types=1);

return [
	'routes' => [
		['name' => 'page#index', 'url' => '/', 'verb' => 'GET'],
		['name' => 'state#get', 'url' => '/api/state', 'verb' => 'GET'],
		['name' => 'state#set', 'url' => '/api/state', 'verb' => 'POST'],
		['name' => 'state#delete', 'url' => '/api/state', 'verb' => 'DELETE'],
		['name' => 'admin#save', 'url' => '/api/admin', 'verb' => 'POST'],
	],
];
