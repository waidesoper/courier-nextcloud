<?php

declare(strict_types=1);

namespace OCA\Courier\Controller;

use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\AdminRequired;
use OCP\AppFramework\Http\RedirectResponse;
use OCP\IConfig;
use OCP\IRequest;
use OCP\IURLGenerator;

/** Saves the server-wide default Microsoft Entra application for Courier. */
class AdminController extends Controller {
	private const MAX_LENGTH = 253;

	public function __construct(
		string $appName,
		IRequest $request,
		private IConfig $config,
		private IURLGenerator $urlGenerator,
	) {
		parent::__construct($appName, $request);
	}

	private function validValue(string $value): bool {
		return strlen($value) <= self::MAX_LENGTH
			&& preg_match('/^[A-Za-z0-9][A-Za-z0-9.\-]*$/', $value) === 1;
	}

	#[AdminRequired]
	public function save(): RedirectResponse {
		$clientId = trim((string)$this->request->getParam('clientId', ''));
		$tenant = trim((string)$this->request->getParam('tenant', ''));

		if ($clientId !== '' && !$this->validValue($clientId)) {
			return $this->back(['courierError' => 'clientId']);
		}
		if ($tenant !== '' && !$this->validValue($tenant)) {
			return $this->back(['courierError' => 'tenant']);
		}

		if ($clientId === '') {
			$this->config->deleteAppValue('courier', 'default_client_id');
		} else {
			$this->config->setAppValue('courier', 'default_client_id', $clientId);
		}
		if ($tenant === '') {
			$this->config->deleteAppValue('courier', 'default_tenant');
		} else {
			$this->config->setAppValue('courier', 'default_tenant', $tenant);
		}

		return $this->back(['courierSaved' => '1']);
	}

	/** @param array<string, string> $query */
	private function back(array $query): RedirectResponse {
		return new RedirectResponse(
			$this->urlGenerator->linkToRoute('settings.AdminSettings.index', ['section' => 'courier'] + $query)
		);
	}
}
