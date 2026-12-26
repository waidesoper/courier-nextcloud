<?php

declare(strict_types=1);

use OCP\Util;

Util::addScript('courier', 'courier-app');
Util::addStyle('courier', 'courier-app-v2');

?>

<div id="courier-root" class="courier-app"
	 data-default-client-id="<?php p($_['defaults']['clientId']); ?>"
	 data-default-tenant="<?php p($_['defaults']['tenant']); ?>"></div>
