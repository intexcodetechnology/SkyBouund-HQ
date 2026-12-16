<?php

namespace App\Http\Requests;

use App\Models\CustomerList;
use App\Services\CustomerValidation;
use Illuminate\Foundation\Http\FormRequest;

class SaveCustomerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            ...CustomerValidation::forData($this->all(), $this->isMethod('patch')),
            // New customers join the list (tab) they were added from; edits keep their list.
            'customer_list_id' => $this->isMethod('patch') ? ['exclude'] : ['nullable', 'uuid', CustomerList::existsRule()],
            // Auto Dialing: an optional call-back reminder saved with a profile edit.
            'remind_in_months' => $this->isMethod('patch') ? ['nullable', 'integer', 'in:1,6,12'] : ['exclude'],
        ];
    }

    public function messages(): array
    {
        return CustomerValidation::messages();
    }

    public function attributes(): array
    {
        return CustomerValidation::attributes();
    }
}
