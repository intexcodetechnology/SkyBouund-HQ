<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ConfirmEmailChange extends Notification
{
    public function __construct(private readonly string $url) {}

    /** @return array<int, string> */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)->subject('Confirm your new SkyBound HQ email')->view('billing.email', [
            'heading' => 'Confirm your new email address',
            'details' => [
                'message' => 'Open this link in the browser where you are signed in to SkyBound HQ. It expires in 60 minutes. If you did not request this, no action is needed.',
                'action_url' => $this->url,
                'action_label' => 'Confirm new email',
            ],
        ]);
    }
}
