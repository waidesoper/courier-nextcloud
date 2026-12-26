<?php

declare(strict_types=1);

namespace OCA\Courier\Controller;

use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IConfig;
use OCP\IRequest;
use OCP\IUserSession;
use OCP\Security\ICrypto;

/**
 * Per-user key/value store for Courier's settings and Microsoft tokens.
 *
 * Values live in the user's Nextcloud preferences and are encrypted with the instance secret. They
 * follow the Nextcloud account across browsers instead of sitting in a single browser profile.
 */
class StateController extends Controller {
	private const PREFERENCE_PREFIX = 'state_';
	private const MAX_KEY_LENGTH = 200;
	private const MAX_VALUE_BYTES = 5 * 1024 * 1024;

	public function __construct(
		string $appName,
		IRequest $request,
		private IConfig $config,
		private IUserSession $userSession,
		private ICrypto $crypto,
	) {
		parent::__construct($appName, $request);
	}

	private function userId(): ?string {
		$user = $this->userSession->getUser();
		return $user === null ? null : $user->getUID();
	}

	/** Preference keys are limited in length, so the stored key is a hash of the requested key. */
	private function preferenceKey(string $key): string {
		return self::PREFERENCE_PREFIX . substr(hash('sha256', $key), 0, 48);
	}

	private function validKey(mixed $key): ?string {
		if (!is_string($key) || $key === '' || strlen($key) > self::MAX_KEY_LENGTH) {
			return null;
		}
		return preg_match('/^[A-Za-z0-9:_.\-]+$/', $key) === 1 ? $key : null;
	}

	#[NoAdminRequired]
	public function get(): JSONResponse {
		$userId = $this->userId();
		if ($userId === null) {
			return new JSONResponse(['error' => 'Not signed in'], Http::STATUS_UNAUTHORIZED);
		}
		$key = $this->validKey($this->request->getParam('key', ''));
		if ($key === null) {
			return new JSONResponse(['value' => null]);
		}
		$stored = (string)$this->config->getUserValue($userId, 'courier', $this->preferenceKey($key), '');
		if ($stored === '') {
			return new JSONResponse(['value' => null]);
		}
		try {
			$json = $this->crypto->decrypt($stored);
		} catch (\Throwable) {
			return new JSONResponse(['value' => null]);
		}
		$envelope = json_decode($json, true);
		if (!is_array($envelope) || ($envelope['key'] ?? null) !== $key) {
			return new JSONResponse(['value' => null]);
		}
		return new JSONResponse(['value' => $envelope['value'] ?? null]);
	}

	#[NoAdminRequired]
	public function set(): JSONResponse {
		$userId = $this->userId();
		if ($userId === null) {
			return new JSONResponse(['error' => 'Not signed in'], Http::STATUS_UNAUTHORIZED);
		}
		$raw = file_get_contents('php://input');
		$body = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
		if (!is_array($body)) {
			$body = [];
		}
		$key = $this->validKey(array_key_exists('key', $body) ? $body['key'] : $this->request->getParam('key', ''));
		if ($key === null) {
			return new JSONResponse(['error' => 'Invalid key'], Http::STATUS_BAD_REQUEST);
		}
		if (!array_key_exists('value', $body)) {
			return new JSONResponse(['error' => 'Missing value'], Http::STATUS_BAD_REQUEST);
		}
		$encoded = json_encode(['key' => $key, 'value' => $body['value']]);
		if ($encoded === false || strlen($encoded) > self::MAX_VALUE_BYTES) {
			return new JSONResponse(['error' => 'Value is too large'], Http::STATUS_REQUEST_ENTITY_TOO_LARGE);
		}
		$this->config->setUserValue($userId, 'courier', $this->preferenceKey($key), $this->crypto->encrypt($encoded));
		return new JSONResponse(['ok' => true]);
	}

	#[NoAdminRequired]
	public function delete(): JSONResponse {
		$userId = $this->userId();
		if ($userId === null) {
			return new JSONResponse(['error' => 'Not signed in'], Http::STATUS_UNAUTHORIZED);
		}
		$key = $this->validKey($this->request->getParam('key', ''));
		if ($key === null) {
			return new JSONResponse(['error' => 'Invalid key'], Http::STATUS_BAD_REQUEST);
		}
		$this->config->deleteUserValue($userId, 'courier', $this->preferenceKey($key));
		return new JSONResponse(['ok' => true]);
	}
}
