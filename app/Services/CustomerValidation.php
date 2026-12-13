<?php

namespace App\Services;

use Illuminate\Validation\Rule;

final class CustomerValidation
{
    public static function rules(bool $updating = false): array
    {
        return [
            'organisation_id' => ['prohibited'], 'branch_id' => ['prohibited'],
            'display_name' => ['required', 'string', 'max:150'],
            'phone' => ['required', 'string', 'regex:/^\+[1-9][0-9]{7,14}$/'],
            'ic' => ['nullable', 'string', 'regex:/^[0-9]{12}$/'],
            'address' => ['nullable', 'string', 'max:2000'],
            'legacy_hp_code' => ['nullable', 'string', 'max:60'],
            'lifecycle_status' => ['required', Rule::in(array_keys(config('crm.lifecycle')))],
            'action_status' => ['required', Rule::in(array_keys(config('crm.outcomes')))],
            'do_not_call' => ['sometimes', 'boolean'],
            'remark' => ['nullable', 'string', 'max:4000'],
            'existing_product' => ['nullable', 'string', 'max:200'],
            'installed_on' => ['nullable', 'date_format:Y-m-d'],
            'expires_on' => ['nullable', 'date_format:Y-m-d'],
            'contract_months' => ['nullable', 'integer', 'between:1,240'],
            'version' => [$updating ? 'required' : 'nullable', 'integer', 'min:1'],
        ];
    }

    public static function forData(array $data, bool $updating = false): array
    {
        $rules = self::rules($updating);
        if (! empty($data['installed_on'])) {
            $rules['expires_on'][] = 'after_or_equal:installed_on';
        }

        return $rules;
    }

    public static function messages(): array
    {
        return [
            'phone.regex' => 'Use international format, for example +60123456789.',
            'ic.regex' => 'Use 12 digits for a Malaysian IC, or leave it blank.',
            'lifecycle_status.in' => 'The customer lifecycle must be one of: '.implode(', ', config('crm.lifecycle')).'.',
            'action_status.in' => 'The lead outcome must be one of: '.implode(', ', config('crm.outcomes')).'.',
        ];
    }

    public static function attributes(): array
    {
        return ['display_name' => 'customer name', 'phone' => 'phone number', 'ic' => 'IC number', 'legacy_hp_code' => 'HP code / source reference', 'lifecycle_status' => 'customer lifecycle', 'action_status' => 'lead outcome', 'existing_product' => 'existing product / model', 'installed_on' => 'installation date', 'expires_on' => 'expiry date', 'contract_months' => 'contract length', 'do_not_call' => 'Do Not Call', 'remark' => 'latest lead remark'];
    }
}
