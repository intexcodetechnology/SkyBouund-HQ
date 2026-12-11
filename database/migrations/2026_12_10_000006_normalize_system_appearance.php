<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('users')->where('appearance', 'system')->update(['appearance' => 'dark']);
    }

    public function down(): void
    {
        // A user's subsequent Light/Dark choice cannot safely be reversed to System.
    }
};
