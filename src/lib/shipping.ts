// Delivery methods and prices (grosze). Used by the delivery page and, at checkout, by the
// server, which takes the price from here, not from the browser.

export type DeliveryMethod = 'event' | 'pickup' | 'paczkomat' | 'courier';

export interface ShippingOption {
    label: string;
    price: number;
    // Whether Stripe asks for a phone number: InPost needs one to ship.
    needsPhone: boolean;
    // Only offered on the buy-now page (/sklep/kup/<slug>), never in the cart's delivery step.
    directOnly?: boolean;
}

// The order is the order on the page. The label is also the shipping rate's name in Stripe, the admin
// panel and the order confirmation email.
export const SHIPPING: Record<DeliveryMethod, ShippingOption> = {
    // Bought at an event (e.g. a book talk, through a QR code) and handed over there.
    event: {label: 'Odbiór na miejscu (wydarzenie)', price: 0, needsPhone: false, directOnly: true},
    pickup: {label: 'Odbiór osobisty w Aptece Designu', price: 0, needsPhone: true},
    paczkomat: {label: 'Paczkomat InPost', price: 1800, needsPhone: true},
    courier: {label: 'Kurier', price: 2000, needsPhone: true},
};

export const PICKUP_CONTACT = {
    email: 'grupa@robocza.org',
    instagram: 'grupa.robocza',
};

export function isDeliveryMethod(value: unknown): value is DeliveryMethod {
    return typeof value === 'string' && Object.hasOwn(SHIPPING, value);
}

// Methods offered for an order from the cart or from the buy-now page.
export function isOfferedFor(method: DeliveryMethod, source: 'cart' | 'direct'): boolean {
    switch (source) {
        case 'cart':
            return !SHIPPING[method].directOnly;
        case 'direct':
            return true;
    }
}

// The delivery chosen on /sklep/dostawa. `point` is set only for Paczkomat.
export interface Delivery {
    method: DeliveryMethod;
    point?: {
        id: string;
        address: string;
    };
}
