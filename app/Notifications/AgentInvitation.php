<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\URL;

/**
 * Sent when an Admin adds an agent by email. The link verifies the address and opens the page
 * where the agent sets their own name and password; the Admin never chooses or sees a password.
 */
final class AgentInvitation extends Notification
{
    /** How long the setup link works. */
    public const DAYS = 3;

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public static function url(User $agent): string
    {
        return URL::temporarySignedRoute('agent.setup', now()->addDays(self::DAYS), [
            'id' => $agent->getKey(),
            'hash' => sha1($agent->getEmailForVerification()),
        ]);
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)->subject('You have been invited to SkyBound HQ')->view('billing.email', [
            'heading' => 'Welcome to SkyBound HQ',
            'details' => [
                'message' => "Your workspace Admin added you as an agent (Agent ID {$notifiable->agent_code}). Verify your email with the button below, then choose your name and password to finish setting up your account. This link expires in ".self::DAYS.' days.',
                'action_url' => self::url($notifiable),
                'action_label' => 'Verify email & set up account',
            ],
        ]);
    }
}
