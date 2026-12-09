import type {CartLine} from './cart';
import type {OrderSource} from './checkout';
import {SHIPPING, isDeliveryMethod, type Delivery} from './shipping';
import {formatPrice} from './price';

// Browser side of the DeliveryOptions component: the delivery choice with the InPost map, the order summary
// and the pay button, which sends the order to /api/checkout and redirects to Stripe.

const GEOWIDGET_URL = 'https://geowidget.inpost.pl/inpost-geowidget';
const POINT_EVENT = 'onpointselect';

export interface DeliveryFormOptions {
    initialDelivery: Delivery | null;
    // Products' total in grosze, read again on every render.
    subtotal: () => number;
    // The order's lines, read when the customer pays.
    items: () => CartLine[];
    source: OrderSource;
    onDeliveryChange?: (delivery: Delivery) => void;
}

export interface DeliveryForm {
    // Updates the summary, e.g. after the products' total changed.
    render: () => void;
}

export function setupDeliveryForm(form: HTMLFormElement, options: DeliveryFormOptions): DeliveryForm {
    const locale = document.documentElement.lang;

    const error = document.getElementById('delivery-error')!;
    const submit = document.getElementById('delivery-submit') as HTMLButtonElement;
    const pointSelected = document.getElementById('point-selected')!;
    const pointPicker = document.getElementById('point-picker')!;
    const geowidgetContainer = document.getElementById('geowidget')!;

    let delivery = options.initialDelivery;
    // Remembered so switching to another method and back keeps the chosen locker.
    let lastPoint = delivery?.point;

    function render() {
        const method = delivery?.method;

        form.querySelectorAll<HTMLElement>('[data-details]').forEach(element => {
            element.hidden = element.dataset.details !== method;
        });
        form.querySelectorAll<HTMLInputElement>('input[name="method"]').forEach(input => {
            input.checked = input.value === method;
        });

        const point = delivery?.point;
        pointSelected.hidden = !point;
        pointPicker.hidden = !!point;
        document.getElementById('point-id')!.textContent = point?.id ?? '';
        document.getElementById('point-address')!.textContent = point?.address ?? '';
        if (method === 'paczkomat' && !point) {
            loadGeowidget();
        }

        const subtotal = options.subtotal();
        const shipping = method ? SHIPPING[method].price : 0;
        document.getElementById('sum-products')!.textContent = formatPrice(subtotal, locale);
        document.getElementById('sum-shipping')!.textContent = method ? formatPrice(shipping, locale) : '—';
        document.getElementById('sum-total')!.textContent = formatPrice(subtotal + shipping, locale);

        const needsPoint = method === 'paczkomat' && !point;
        error.textContent = needsPoint ? 'Wybierz paczkomat, aby przejść dalej.' : '';
        submit.disabled = !method || needsPoint;
    }

    function setDelivery(next: Delivery) {
        delivery = next;
        options.onDeliveryChange?.(next);
        render();
    }

    let geowidgetLoaded = false;

    // The InPost script and map are only loaded once Paczkomat is chosen.
    function loadGeowidget() {
        if (geowidgetLoaded) {
            return;
        }
        geowidgetLoaded = true;

        const token = import.meta.env.PUBLIC_INPOST_GEOWIDGET_TOKEN;
        if (!token) {
            geowidgetContainer.textContent = 'Mapa paczkomatów jest chwilowo niedostępna.';
            return;
        }

        const stylesheet = document.createElement('link');
        stylesheet.rel = 'stylesheet';
        stylesheet.href = `${GEOWIDGET_URL}.css`;
        document.head.append(stylesheet);

        const script = document.createElement('script');
        script.src = `${GEOWIDGET_URL}.js`;
        script.defer = true;
        document.head.append(script);

        const widget = document.createElement('inpost-geowidget');
        widget.setAttribute('token', token);
        widget.setAttribute('language', 'pl');
        widget.setAttribute('config', 'parcelCollect');
        widget.setAttribute('onpoint', POINT_EVENT);
        widget.style.display = 'block';
        widget.style.height = '100%';
        widget.addEventListener(POINT_EVENT, event => {
            const point = (event as CustomEvent).detail;
            if (typeof point?.name !== 'string') {
                return;
            }
            const address = [point.address?.line1, point.address?.line2].filter(Boolean).join(', ');
            lastPoint = {id: point.name, address};
            setDelivery({method: 'paczkomat', point: lastPoint});
        });
        geowidgetContainer.append(widget);
    }

    form.addEventListener('change', event => {
        const input = event.target as HTMLInputElement;
        if (input.name !== 'method' || !isDeliveryMethod(input.value)) {
            return;
        }
        setDelivery({method: input.value, point: input.value === 'paczkomat' ? lastPoint : undefined});
    });

    document.getElementById('point-change')!.addEventListener('click', () => {
        pointSelected.hidden = true;
        pointPicker.hidden = false;
        loadGeowidget();
    });

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!delivery) {
            return;
        }

        submit.disabled = true;
        error.textContent = '';
        try {
            const response = await fetch('/api/checkout', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({items: options.items(), delivery, source: options.source}),
            });
            const result = await response.json().catch(() => ({}));
            if (response.ok && result.url) {
                window.location.href = result.url;
                return;
            }
            error.textContent = result.error ?? 'Nie udało się rozpocząć płatności. Spróbuj ponownie.';
        } catch {
            error.textContent = 'Brak połączenia. Spróbuj ponownie.';
        }
        submit.disabled = false;
    });

    // Coming back from Stripe with the back button restores the page with the button disabled.
    window.addEventListener('pageshow', event => {
        if (event.persisted && !form.hidden) {
            render();
        }
    });

    return {render};
}

// Stripe sends the customer back with ?anulowano when they cancel the payment: shows the notice and drops
// the parameter, so reloading the page doesn't show it again.
export function showCancelledNotice(notice: HTMLElement): void {
    const queryParameters = new URLSearchParams(window.location.search);
    if (!queryParameters.has('anulowano')) {
        return;
    }
    notice.hidden = false;
    queryParameters.delete('anulowano');
    history.replaceState(null, '', window.location.pathname + (queryParameters.size ? `?${queryParameters}` : ''));
}
