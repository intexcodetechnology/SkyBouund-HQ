<?php

namespace App\Services;

use App\Services\Billing\BillingConfiguration;

/**
 * Converts common spreadsheet variations into the values the customer rules accept.
 * Only unambiguous conversions are made; anything else is left for validation to report.
 */
final class CustomerImportNormalizer
{
    /** Country code added to local numbers, read once per import from the platform's regional settings. */
    private ?string $countryCode = null;

    /** Extra header names (compared after lowercasing and removing punctuation/spaces). */
    private const HEADER_ALIASES = [
        'display_name' => ['name', 'customer', 'customername', 'fullname', 'clientname', 'client', 'nama', 'namapelanggan', 'pelanggan'],
        'phone' => ['phone', 'phoneno', 'phonenumber', 'mobile', 'mobileno', 'mobilenumber', 'handphone', 'hp', 'hpno', 'tel', 'telno', 'telephone', 'contact', 'contactno', 'contactnumber', 'notelefon', 'notel', 'telefon', 'nombortelefon'],
        'ic' => ['ic', 'icno', 'icnumber', 'nric', 'mykad', 'noic', 'nokp', 'kadpengenalan'],
        'legacy_hp_code' => ['hpcode', 'sourcereference', 'source', 'reference', 'refno'],
        'address' => ['address', 'customeraddress', 'alamat'],
        'lifecycle_status' => ['lifecycle', 'customerlifecycle', 'customerstatus', 'lifecyclestatus'],
        'action_status' => ['leadoutcome', 'outcome', 'leadstatus', 'callstatus', 'callresult', 'result'],
        'existing_product' => ['product', 'model', 'existingproduct', 'productmodel', 'produk'],
        'installed_on' => ['installationdate', 'installdate', 'installeddate', 'installedon', 'tarikhpasang'],
        'expires_on' => ['expirydate', 'expiry', 'expiredate', 'expirationdate', 'expireson', 'tarikhtamat'],
        'contract_months' => ['contractlength', 'contractlengthmonths', 'contract', 'contractmonths', 'tempohkontrak'],
        'do_not_call' => ['donotcall', 'dnc'],
        'remark' => ['remark', 'remarks', 'latestleadremark', 'note', 'notes', 'comment', 'comments', 'catatan'],
    ];

    /** Extra words for status columns, on top of each value's key and label. Add client wording here. */
    private const VALUE_ALIASES = [
        'lifecycle' => [
            'active' => ['aktif', 'existingcustomer', 'existing', 'currentcustomer'],
            'installation' => ['installed', 'install', 'pemasangan'],
            'pending' => ['pend', 'menunggu'],
        ],
        'outcomes' => [
            'new' => ['baru', 'newlead', 'leadbaru'],
            'no_answer' => ['noresponse', 'unanswered', 'notanswered', 'tidakberjawab', 'takangkat'],
            'callback' => ['callagain', 'calllater', 'telefonsemula'],
            'follow_up' => ['followup', 'followups'],
            'interested' => ['berminat'],
            'change_package' => ['changepackage', 'tukarpakej', 'upgrade'],
            'not_interested' => ['notinterest', 'noninterested', 'tidakberminat', 'takberminat'],
            'closed' => ['close', 'done', 'completed', 'selesai'],
        ],
    ];

    public function field(string $header): ?string
    {
        $compact = $this->compact($header);
        foreach (CustomerImport::HEADERS as $index => $label) {
            if ($compact === $this->compact($label) || $compact === $this->compact(CustomerImport::FIELDS[$index])) {
                return CustomerImport::FIELDS[$index];
            }
        }
        foreach (self::HEADER_ALIASES as $field => $aliases) {
            if (in_array($compact, $aliases, true)) {
                return $field;
            }
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{0: array<string, mixed>, 1: list<string>}
     */
    public function normalize(array $data): array
    {
        $corrections = [];
        if (isset($data['phone'])) {
            $phone = $this->phone((string) $data['phone']);
            if ($phone !== $data['phone']) {
                $data['phone'] = $phone;
                $corrections[] = 'Phone number converted to international format.';
            }
        }
        foreach (['lifecycle_status' => ['lifecycle', 'Customer lifecycle'], 'action_status' => ['outcomes', 'Lead outcome']] as $field => [$vocabulary, $label]) {
            if (! isset($data[$field])) {
                continue;
            }
            $key = $this->vocabulary((string) $data[$field], $vocabulary);
            if ($key !== null) {
                $exact = strcasecmp((string) $data[$field], $key) === 0 || strcasecmp((string) $data[$field], config('crm.'.$vocabulary)[$key]) === 0;
                if (! $exact) {
                    $corrections[] = $label.' "'.mb_substr((string) $data[$field], 0, 40).'" matched to "'.config('crm.'.$vocabulary)[$key].'".';
                }
                $data[$field] = $key;
            }
        }
        foreach (['installed_on' => 'Installation date', 'expires_on' => 'Expiry date'] as $field => $label) {
            if (isset($data[$field])) {
                $date = $this->date((string) $data[$field]);
                if ($date !== $data[$field]) {
                    $data[$field] = $date;
                    $corrections[] = $label.' converted to YYYY-MM-DD.';
                }
            }
        }
        if (isset($data['contract_months']) && preg_match('/^\s*(\d+)\s*(months?|mths?|bulan)?\s*$/iD', (string) $data['contract_months'], $match)) {
            $data['contract_months'] = $match[1];
        }
        if (isset($data['ic'])) {
            $digits = preg_replace('/[\s-]/', '', (string) $data['ic']);
            if (preg_match('/^[0-9]{12}$/D', $digits)) {
                $data['ic'] = $digits;
            }
        }

        return [$data, $corrections];
    }

    /** Malaysian local, missing-plus and Excel-number forms become +60…; anything else is returned untouched. */
    public function phone(string $value): string
    {
        $value = trim($value);
        if (preg_match('/^\+?[0-9]+(\.[0-9]+)?E\+?[0-9]+$/iD', $value)) {
            return $value; // Excel scientific notation has already lost digits; never guess them.
        }
        if (! preg_match('/^\+?[0-9\s().\/-]+$/D', $value)) {
            return $value;
        }
        $digits = preg_replace('/\D/', '', $value);
        $country = $this->countryCode ??= app(BillingConfiguration::class)->regional()['phone_country_code'];
        $candidate = match (true) {
            str_starts_with($value, '+') => '+'.$digits,
            str_starts_with($digits, '00') => '+'.substr($digits, 2),
            str_starts_with($digits, $country) && strlen($digits) >= 10 => '+'.$digits,
            str_starts_with($digits, '0') => '+'.$country.substr($digits, 1),
            strlen($digits) >= 8 && strlen($digits) <= 10 => '+'.$country.$digits, // leading 0 removed by Excel
            default => $value,
        };

        return preg_match('/^\+[1-9][0-9]{7,14}$/D', $candidate) ? $candidate : $value;
    }

    public function vocabulary(string $value, string $vocabulary): ?string
    {
        $compact = $this->compact($value);
        foreach (config('crm.'.$vocabulary) as $key => $label) {
            $accepted = [$this->compact($key), $this->compact($label), ...(self::VALUE_ALIASES[$vocabulary][$key] ?? [])];
            if (in_array($compact, $accepted, true)) {
                return $key;
            }
        }

        return null;
    }

    /** Accepts YYYY-MM-DD, YYYY/MM/DD and day-first DD/MM/YYYY, DD-MM-YYYY or DD.MM.YYYY. */
    public function date(string $value): string
    {
        $value = trim($value);
        if (preg_match('/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})$/D', $value, $m)) {
            [$year, $month, $day] = [$m[1], $m[2], $m[3]];
        } elseif (preg_match('/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/D', $value, $m)) {
            [$day, $month, $year] = [$m[1], $m[2], $m[3]];
        } else {
            return $value;
        }

        return checkdate((int) $month, (int) $day, (int) $year) ? sprintf('%04d-%02d-%02d', $year, $month, $day) : $value;
    }

    private function compact(string $value): string
    {
        return preg_replace('/[^a-z0-9]+/', '', strtolower(ltrim($value, "\xEF\xBB\xBF")));
    }
}
