<?php

declare(strict_types=1);

?>

<div class="section">
	<h2>Courier</h2>
	<p class="settings-hint">
		Optional default Microsoft Entra application for Courier. Users who have not set their own
		application (client) ID or tenant use these values. Leave a field empty to clear it.
	</p>

	<?php if (!empty($_['saved'])): ?>
		<p class="settings-hint" role="status">Default Entra application saved.</p>
	<?php endif; ?>
	<?php if (!empty($_['error'])): ?>
		<p class="settings-hint" role="alert" style="color: var(--color-error);"><?php p($_['error']); ?></p>
	<?php endif; ?>

	<form method="post" action="<?php p($_['saveUrl']); ?>">
		<input type="hidden" name="requesttoken" value="<?php p($_['requesttoken'] ?? ''); ?>">

		<p>
			<label for="courier-default-client-id">Application (client) ID</label><br>
			<input
				type="text"
				id="courier-default-client-id"
				name="clientId"
				value="<?php p($_['clientId']); ?>"
				placeholder="00000000-0000-0000-0000-000000000000"
				autocomplete="off"
				style="width: 360px; max-width: 100%;">
		</p>

		<p>
			<label for="courier-default-tenant">Directory (tenant)</label><br>
			<input
				type="text"
				id="courier-default-tenant"
				name="tenant"
				value="<?php p($_['tenant']); ?>"
				placeholder="organizations"
				autocomplete="off"
				style="width: 360px; max-width: 100%;">
		</p>

		<p>
			<button type="submit" class="button primary">Save</button>
		</p>
	</form>
</div>
