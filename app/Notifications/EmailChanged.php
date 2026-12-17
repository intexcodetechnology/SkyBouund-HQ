<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Sent to the previous address so an unexpected change is noticed. */
class EmailChanged extends Notification
{
    /** @return array<int, string> */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)->subject('Your SkyBound HQ email was changed')->view('billing.email', [
            'heading' => 'Your email address was changed',
            'details' => [
                'message' => 'This address is no longer used to sign in to SkyBound HQ. If you did not make this change, contact support immediately.',
                'action_url' => url('/'),
                'action_label' => 'Open SkyBound HQ',
            ],
        ]);
    }
}
