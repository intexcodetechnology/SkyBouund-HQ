<?php

namespace App\Http\Requests;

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
        return CustomerValidation::forData($this->all(), $this->isMethod('patch'));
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
