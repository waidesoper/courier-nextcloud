<?php

declare(strict_types=1);

namespace OCA\Courier\Settings;

use OCP\AppFramework\Http\TemplateResponse;
use OCP\IConfig;
use OCP\IRequest;
use OCP\IURLGenerator;
use OCP\Settings\ISettings;

/**
 * Server-wide defaults for the Microsoft Entra application.
 *
 * Users who have not saved their own application (client) ID or tenant in Courier use these values.
 */
class AdminSettings implements ISettings {
	public function __construct(
		private IConfig $config,
		private IRequest $request,
		private IURLGenerator $urlGenerator,
	) {
	}

	public function getForm(): TemplateResponse {
		$errors = [
			'clientId' => 'The application (client) ID has an invalid format.',
			'tenant' => 'The directory (tenant) has an invalid format.',
		];
		$error = (string)$this->request->getParam('courierError', '');

		return new TemplateResponse('courier', 'admin', [
			'clientId' => (string)$this->config->getAppValue('courier', 'default_client_id', ''),
			'tenant' => (string)$this->config->getAppValue('courier', 'default_tenant', ''),
			'saveUrl' => $this->urlGenerator->linkToRoute('courier.admin.save'),
			'saved' => $this->request->getParam('courierSaved') === '1',
			'error' => $errors[$error] ?? '',
		]);
	}

	public function getSection(): string {
		return 'courier';
	}

	public function getPriority(): int {
		return 10;
	}
}
