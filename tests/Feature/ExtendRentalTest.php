<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Category;
use App\Models\PriceList;
use App\Models\RentalSession;
use App\Models\Role;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class ExtendRentalTest extends TestCase
{
    use LazilyRefreshDatabase;

    private User $admin;

    private Category $category;

    private Unit $unit;

    private PriceList $oneHour;

    private RentalSession $rental;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(Carbon::parse('2026-10-01 10:50'));

        $this->admin = User::factory()->create(['role_id' => Role::firstOrCreate(['name' => Role::ADMIN])->id]);
        $this->category = Category::factory()->create();
        $this->unit = Unit::create([
            'category_id' => $this->category->id,
            'name' => 'PS4-001',
            'unit_code' => 'PS4-001',
            'status' => Unit::STATUS_PLAYING,
            'is_active' => true,
        ]);
        $this->oneHour = PriceList::create([
            'category_id' => $this->category->id,
            'label' => '1 Jam',
            'duration_minutes' => 60,
            'price' => 10000,
            'is_active' => true,
        ]);
        $this->rental = RentalSession::create([
            'unit_id' => $this->unit->id,
            'admin_id' => $this->admin->id,
            'price_list_id' => $this->oneHour->id,
            'customer_name' => 'Budi',
            'rental_start_time' => Carbon::parse('2026-10-01 10:00'),
            'rental_end_time' => Carbon::parse('2026-10-01 11:00'),
            'duration_minutes' => 60,
            'total_price' => 10000,
            'status' => RentalSession::STATUS_ACTIVE,
        ]);
    }

    public function test_extension_is_added_to_remaining_time_and_price(): void
    {
        $response = $this->actingAs($this->admin)->patch(route('admin.rentals.extend', $this->rental), [
            'price_list_id' => $this->oneHour->id,
        ]);

        $response->assertRedirect()
            ->assertSessionHas('status', 'Waktu rental unit PS4-001 ditambah. Selesai jam 12:00.');

        $this->rental->refresh();
        $this->assertSame('2026-10-01 12:00:00', $this->rental->rental_end_time->format('Y-m-d H:i:s'));
        $this->assertSame(70 * 60, $this->rental->remainingSeconds());
        $this->assertSame(120, $this->rental->duration_minutes);
        $this->assertSame('20000.00', $this->rental->total_price);
    }

    public function test_rejects_price_list_from_another_category(): void
    {
        $otherPrice = PriceList::create([
            'category_id' => Category::factory()->create()->id,
            'label' => '1 Jam',
            'duration_minutes' => 60,
            'price' => 5000,
            'is_active' => true,
        ]);

        $response = $this->actingAs($this->admin)->patch(route('admin.rentals.extend', $this->rental), [
            'price_list_id' => $otherPrice->id,
        ]);

        $response->assertSessionHasErrors(['price_list_id' => 'Durasi & harga yang dipilih tidak berlaku untuk kategori unit ini.']);
        $this->assertRentalUnchanged();
    }

    public function test_rejects_extension_that_collides_with_next_booking(): void
    {
        Booking::create([
            'booking_code' => 'BK-NEXT',
            'unit_id' => $this->unit->id,
            'price_list_id' => $this->oneHour->id,
            'customer_name' => 'Pelanggan',
            'whatsapp_number' => '0811',
            'booking_date' => '2026-10-01',
            'start_time' => Carbon::parse('2026-10-01 11:45'),
            'end_time' => Carbon::parse('2026-10-01 12:45'),
            'duration_minutes' => 60,
            'total_price' => 10000,
            'status' => Booking::STATUS_CONFIRMED,
        ]);

        $response = $this->actingAs($this->admin)->patch(route('admin.rentals.extend', $this->rental), [
            'price_list_id' => $this->oneHour->id,
        ]);

        $response->assertSessionHasErrors(['price_list_id' => 'Unit ini ada booking BK-NEXT jam 11:45. Tambahan waktu maksimal 30 menit.']);
        $this->assertRentalUnchanged();
    }

    public function test_rejects_rental_that_is_no_longer_active(): void
    {
        $this->rental->update(['status' => RentalSession::STATUS_COMPLETED]);

        $response = $this->actingAs($this->admin)->patch(route('admin.rentals.extend', $this->rental), [
            'price_list_id' => $this->oneHour->id,
        ]);

        $response->assertSessionHasErrors(['status' => 'Sesi rental ini sudah tidak aktif.']);
        $this->assertRentalUnchanged();
    }

    public function test_rejects_missing_duration(): void
    {
        $response = $this->actingAs($this->admin)->patch(route('admin.rentals.extend', $this->rental), []);

        $response->assertSessionHasErrors(['price_list_id' => 'Pilih durasi tambahan terlebih dahulu.']);
        $this->assertRentalUnchanged();
    }

    public function test_customer_cannot_extend_rental(): void
    {
        $customer = User::factory()->create(['role_id' => Role::firstOrCreate(['name' => Role::CUSTOMER])->id]);

        $response = $this->actingAs($customer)->patch(route('admin.rentals.extend', $this->rental), [
            'price_list_id' => $this->oneHour->id,
        ]);

        $response->assertForbidden();
        $this->assertRentalUnchanged();
    }

    public function test_active_rental_card_offers_extension_options(): void
    {
        $response = $this->actingAs($this->admin)->get(route('admin.rentals.data'));

        $response->assertSee(route('admin.rentals.extend', $this->rental), false)
            ->assertSee('1 Jam — Rp 10.000');
    }

    private function assertRentalUnchanged(): void
    {
        $this->rental->refresh();
        $this->assertSame('2026-10-01 11:00:00', $this->rental->rental_end_time->format('Y-m-d H:i:s'));
        $this->assertSame(60, $this->rental->duration_minutes);
        $this->assertSame('10000.00', $this->rental->total_price);
    }
}
