<?php

declare(strict_types=1);

namespace OCA\Courier\Settings;

use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\Settings\IIconSection;

/** Admin settings section for Courier. */
class Section implements IIconSection {
	public function __construct(
		private IL10N $l10n,
		private IURLGenerator $urlGenerator,
	) {
	}

	public function getID(): string {
		return 'courier';
	}

	public function getName(): string {
		return $this->l10n->t('Courier');
	}

	public function getPriority(): int {
		return 75;
	}

	public function getIcon(): string {
		return $this->urlGenerator->imagePath('courier', 'courier.svg');
	}
}
