<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Category;
use App\Models\PriceList;
use App\Models\RentalSession;
use App\Models\Role;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class DeletedUnitBookingTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private Unit $unit;

    private Booking $booking;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(Carbon::parse('2026-10-20 10:00'));

        $this->admin = User::factory()->create(['role_id' => Role::firstOrCreate(['name' => Role::ADMIN])->id]);
        $category = Category::factory()->create();
        $this->unit = Unit::create(['category_id' => $category->id, 'name' => 'PS 03', 'unit_code' => 'PS-03', 'status' => Unit::STATUS_AVAILABLE, 'is_active' => true]);
        $priceList = PriceList::create(['category_id' => $category->id, 'label' => '1 Jam', 'duration_minutes' => 60, 'price' => 10000, 'is_active' => true]);

        $this->booking = Booking::create([
            'booking_code' => 'BK-DEL',
            'unit_id' => $this->unit->id,
            'price_list_id' => $priceList->id,
            'customer_name' => 'Customer',
            'whatsapp_number' => '081234567890',
            'booking_date' => '2026-10-20',
            'start_time' => Carbon::parse('2026-10-20 20:00'),
            'end_time' => Carbon::parse('2026-10-20 21:00'),
            'duration_minutes' => 60,
            'total_price' => 10000,
            'status' => Booking::STATUS_PENDING,
        ]);
    }

    public function test_unit_with_upcoming_booking_cannot_be_deleted(): void
    {
        $this->actingAs($this->admin)
            ->delete(route('admin.units.destroy', $this->unit))
            ->assertSessionHas('error');

        $this->assertFalse($this->unit->fresh()->trashed());
    }

    public function test_unit_in_active_rental_cannot_be_deleted(): void
    {
        $this->booking->update(['status' => Booking::STATUS_CANCELLED]);
        RentalSession::create([
            'unit_id' => $this->unit->id,
            'admin_id' => $this->admin->id,
            'customer_name' => 'Walk-in',
            'rental_start_time' => now(),
            'rental_end_time' => now()->addHour(),
            'duration_minutes' => 60,
            'total_price' => 10000,
            'status' => RentalSession::STATUS_ACTIVE,
        ]);

        $this->actingAs($this->admin)
            ->delete(route('admin.units.destroy', $this->unit))
            ->assertSessionHas('error');

        $this->assertFalse($this->unit->fresh()->trashed());
    }

    public function test_pages_still_work_when_the_unit_was_already_deleted(): void
    {
        $this->unit->delete();

        $this->actingAs($this->admin)->get(route('admin.billing.create'))
            ->assertOk()
            ->assertSee('PS 03')
            ->assertSee('Unit dihapus');

        $this->actingAs($this->admin)->get(route('admin.bookings.index'))->assertOk()->assertSee('PS 03');
        $this->actingAs($this->admin)->get(route('admin.bookings.show', $this->booking))->assertOk()->assertSee('PS 03');

        $this->actingAs($this->admin)
            ->post(route('admin.billing.start-from-booking', $this->booking))
            ->assertSessionHasErrors('booking');

        $this->assertSame(0, RentalSession::count());
    }
}
