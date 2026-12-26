<?php

declare(strict_types=1);

namespace OCA\Courier\Controller;

use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\IConfig;
use OCP\IRequest;

class PageController extends Controller {
	public function __construct(
		string $appName,
		IRequest $request,
		private IConfig $config,
	) {
		parent::__construct($appName, $request);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	public function index(): TemplateResponse {
		$response = new TemplateResponse('courier', 'index', [
			'defaults' => [
				'clientId' => (string)$this->config->getAppValue('courier', 'default_client_id', ''),
				'tenant' => (string)$this->config->getAppValue('courier', 'default_tenant', ''),
			],
		]);
		$policy = new ContentSecurityPolicy();
		// Microsoft Graph, the Entra ID sign-in endpoints and quick action endpoints are called from the browser.
		$policy->addAllowedConnectDomain('https:');
		// Message bodies render in a sandboxed iframe and may load remote images after the user allows them.
		$policy->addAllowedImageDomain('https:');
		// Attachment previews open as blob: URLs in an iframe; message HTML uses srcdoc iframes.
		$policy->addAllowedFrameDomain('blob:');
		$policy->addAllowedFrameDomain('https:');
		$response->setContentSecurityPolicy($policy);
		return $response;
	}
}
