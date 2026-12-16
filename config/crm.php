<?php

return [
    // Draft vocabulary: keep labels configurable until client sign-off.
    'lifecycle' => ['active' => 'Active', 'installation' => 'Installation', 'pending' => 'Pending', 'expiring_soon' => 'Expiring Soon', 'expired' => 'Expired'],
    'outcomes' => ['new' => 'New', 'no_answer' => 'No Answer', 'callback' => 'Call Back', 'follow_up' => 'Follow Up', 'interested' => 'Interested', 'change_package' => 'Change Package', 'not_interested' => 'Not Interested', 'closed' => 'Closed'],
    // Country code added to local phone numbers (e.g. 012-3456789) during spreadsheet import.
    'import_default_country_code' => '60',
    'task_statuses' => ['open' => 'Open', 'in_progress' => 'In Progress', 'completed' => 'Completed', 'cancelled' => 'Cancelled'],
];
