import { applyOrders, canJoin, canSwap, dropStops, fromRows, setStopType, toRows, RouteStopRow, orderConflicts, shipTogetherMode, shipTogetherProblem, waypointsForApi, RouteForm, OrderForShipment } from '../shipmentFromOrders';

const emptyForm: RouteForm = {
  customerId: '', mode: '', useCustomRoute: true, originId: '', destinationId: '', pickupWaypoints: [], waypoints: [],
  pickupDate: '', deliveryDate: '', tempControlled: false, hazmat: false,
};

const order = (overrides: Partial<OrderForShipment> = {}): OrderForShipment => ({
  id: 'o1', orderNumber: 'ORD-1', customerId: 'cust-1', originId: 'origin', destinationId: 'drop-a',
  serviceLevel: 'LTL', temperatureControl: 'ambient', requiresHazmat: false,
  requestedPickupDate: '2026-10-05T00:00:00.000Z', requestedDeliveryDate: '2026-10-08T00:00:00.000Z',
  ...overrides,
});

describe('applyOrders', () => {
  it('fills an empty custom-route form from the orders, ending at the last drop', () => {
    const form = applyOrders(emptyForm, [
      order(),
      order({ id: 'o2', orderNumber: 'ORD-2', destinationId: 'drop-b', requestedPickupDate: '2026-10-04', requestedDeliveryDate: '2026-10-09', temperatureControl: 'frozen' }),
    ]);
    expect(form).toMatchObject({
      customerId: 'cust-1', mode: 'LTL', originId: 'origin', destinationId: 'drop-b', waypoints: ['drop-a'],
      pickupDate: '2026-10-04', deliveryDate: '2026-10-09', tempControlled: true, hazmat: false,
    });
  });

  it('never overwrites what the user set, and adds a later order’s drop before the destination', () => {
    const edited = { ...emptyForm, customerId: 'cust-1', mode: 'LTL', originId: 'origin', destinationId: 'final', pickupDate: '2026-10-06' };
    const form = applyOrders(edited, [order({ destinationId: 'drop-a', requestedPickupDate: '2026-10-07' })]);
    expect(form).toMatchObject({ destinationId: 'final', waypoints: ['drop-a'], pickupDate: '2026-10-06' });
  });

  it('on a lane, adds only the drops the lane does not already cover', () => {
    const onLane = { ...emptyForm, useCustomRoute: false, laneOriginId: 'origin', laneDestinationId: 'drop-b', waypoints: ['hub'] };
    const form = applyOrders(onLane, [order({ destinationId: 'drop-b' }), order({ id: 'o2', destinationId: 'drop-c' })]);
    expect(form.waypoints).toEqual(['hub', 'drop-c']);
    expect(form.originId).toBe('');
  });
});

describe('applyOrders with several origins (#329)', () => {
  it('makes each further origin a pickup after the first, and accepts the result', () => {
    const orders = [order(), order({ id: 'o2', orderNumber: 'ORD-2', originId: 'origin-b', destinationId: 'drop-b' })];
    const form = applyOrders(emptyForm, orders);
    expect(form).toMatchObject({ originId: 'origin', pickupWaypoints: ['origin-b'], waypoints: ['drop-a'], destinationId: 'drop-b' });
    expect(orderConflicts(form, orders)).toEqual([]);
  });
});

describe('orderConflicts', () => {
  const filled = applyOrders(emptyForm, [order()]);

  it('is empty for a form the orders filled in', () => {
    expect(orderConflicts(filled, [order()])).toEqual([]);
  });

  it('flags edits that no longer fit the orders', () => {
    expect(orderConflicts({ ...filled, customerId: 'cust-2' }, [order()])).toEqual(["Le client du voyage n’est pas celui des commandes."]);
    expect(orderConflicts({ ...filled, mode: 'FTL' }, [order()])).toEqual(["Les commandes sont en LTL, mais le mode du voyage est FTL."]);
    expect(orderConflicts({ ...filled, originId: 'elsewhere' }, [order()])).toEqual(["Le chargement de ORD-1 n’est pas un arrêt de cet itinéraire."]);
    expect(orderConflicts({ ...filled, destinationId: 'elsewhere' }, [order()])).toEqual(["Le déchargement de ORD-1 n’est pas un arrêt de cet itinéraire."]);
  });

  it('flags orders that cannot share a shipment', () => {
    const problems = orderConflicts(emptyForm, [order({ serviceLevel: 'FTL' }), order({ id: 'o2', serviceLevel: 'FTL', customerId: 'cust-2' })]);
    expect(problems).toEqual(expect.arrayContaining([
      "Les commandes appartiennent à des clients différents, et un voyage ne peut avoir qu’un seul client.",
      'Un voyage FTL ne transporte qu’une seule commande.',
    ]));
  });
});

describe('canJoin', () => {
  it('only offers LTL orders for the same customer, not already attached, from any origin (#329)', () => {
    const attached = [order()];
    expect(canJoin(order({ id: 'o2' }), attached)).toBe(true);
    expect(canJoin(order({ id: 'o1' }), attached)).toBe(false);
    expect(canJoin(order({ id: 'o2', customerId: 'cust-2' }), attached)).toBe(false);
    expect(canJoin(order({ id: 'o2', originId: 'other' }), attached)).toBe(true);
    expect(canJoin(order({ id: 'o2', serviceLevel: 'FTL' }), [order({ serviceLevel: 'FTL' })])).toBe(false);
    expect(canJoin(order({ serviceLevel: 'FTL' }), [])).toBe(true);
  });
});

describe('shipTogetherProblem', () => {
  const available = (overrides: Partial<OrderForShipment> = {}) => ({ ...order(overrides), status: 'verified' });

  it('allows two or more available LTL orders for one customer from one origin', () => {
    expect(shipTogetherProblem([available(), available({ id: 'o2', destinationId: 'drop-b' })])).toBeNull();
  });

  it('explains why a selection cannot be shipped together', () => {
    expect(shipTogetherProblem([available()])).toBe('Sélectionnez au moins deux commandes à regrouper dans un même voyage.');
    expect(shipTogetherProblem([available(), { ...available({ id: 'o2' }), status: 'assigned' }])).toBe('Seules les commandes disponibles peuvent être expédiées.');
    expect(shipTogetherProblem([available(), available({ id: 'o2', serviceLevel: 'FTL' })])).toBe('Les commandes FTL voyagent sur leur propre voyage.');
    expect(shipTogetherProblem([available(), available({ id: 'o2', customerId: 'cust-2' })])).toBeNull();
    expect(shipTogetherProblem([available(), available({ id: 'o2', originId: 'other' })])).toBeNull();
  });
});


describe('shipTogetherMode (#329)', () => {
  it('makes one shipment for one customer and a consolidation across customers', () => {
    expect(shipTogetherMode([order(), order({ id: 'o2' })])).toEqual({ kind: 'shipment' });
    expect(shipTogetherMode([order(), order({ id: 'o2', customerId: 'cust-2' }), order({ id: 'o3', customerId: 'cust-3' })]))
      .toEqual({ kind: 'consolidation', customers: 3 });
  });
});

describe('other stops (#345)', () => {
  it('never counts a fuel or rest stop as somewhere an order can drop', () => {
    const form = { ...emptyForm, originId: 'origin', destinationId: 'drop-b', waypoints: ['fuel-1', 'drop-a'], otherStops: { 'fuel-1': { purpose: 'fuel', label: '' } } };
    expect(dropStops(form)).toEqual(['drop-a', 'drop-b']);
    expect(orderConflicts(form, [order({ destinationId: 'fuel-1' })])).toEqual(["Le déchargement de ORD-1 n’est pas un arrêt de cet itinéraire."]);
  });

  it('sends other stops to the API with their purpose and name', () => {
    expect(waypointsForApi(['a', '', 'f'], { f: { purpose: 'customs', label: ' Laredo ' } }))
      .toEqual(['a', { locationId: 'f', stopType: 'other', purpose: 'customs', label: 'Laredo' }]);
  });
});

describe('the ordered stop list (#345)', () => {
  const row = (locationId: string, type: RouteStopRow['type'], label = ''): RouteStopRow => ({ locationId, type, label });
  const types = (rows: RouteStopRow[]) => rows.map((r) => `${r.type}:${r.locationId}`);

  it('reads the pickup and drop lists as one list, other stops by their purpose', () => {
    const others = { fuel: { purpose: 'fuel', label: '' }, yard: { purpose: 'other', label: 'Yard 4' } };
    expect(toRows({ pickupWaypoints: ['p1', 'fuel'], waypoints: ['yard', 'd1'], otherStops: others }))
      .toEqual([row('p1', 'pickup'), row('fuel', 'fuel'), row('yard', 'other', 'Yard 4'), row('d1', 'drop')]);
  });

  it('splits the list back after the last pickup, other stops keeping their place', () => {
    const rows = [row('p1', 'pickup'), row('fuel', 'fuel'), row('p2', 'pickup'), row('yard', 'other', 'Yard 4'), row('d1', 'drop')];
    expect(fromRows(rows)).toEqual({
      pickupWaypoints: ['p1', 'fuel', 'p2'],
      waypoints: ['yard', 'd1'],
      otherStops: { fuel: { purpose: 'fuel', label: '' }, yard: { purpose: 'other', label: 'Yard 4' } },
    });
  });

  it('round-trips without moving anything', () => {
    const value = { pickupWaypoints: ['p1'], waypoints: ['fuel', 'd1'], otherStops: { fuel: { purpose: 'fuel', label: '' } } };
    expect(fromRows(toRows(value))).toEqual(value);
  });

  it('keeps a stop with no location yet, whatever its type', () => {
    const rows = setStopType([row('', 'drop')], 0, 'customs');
    expect(rows).toEqual([row('', 'customs')]);
    expect(fromRows(rows).waypoints).toEqual(['']);
  });

  it('moves a stop made a pickup up before the drops, and one made a drop down after the pickups', () => {
    const rows = [row('p1', 'pickup'), row('d1', 'drop'), row('fuel', 'fuel'), row('d2', 'drop')];
    expect(types(setStopType(rows, 3, 'pickup'))).toEqual(['pickup:p1', 'pickup:d2', 'drop:d1', 'fuel:fuel']);
    expect(types(setStopType([row('p1', 'pickup'), row('p2', 'pickup'), row('d1', 'drop')], 0, 'drop'))).toEqual(['pickup:p2', 'drop:p1', 'drop:d1']);
    expect(types(setStopType(rows, 1, 'rest'))).toEqual(['pickup:p1', 'rest:d1', 'fuel:fuel', 'drop:d2']);
  });

  it('only asks other stops for a name, and drops it when the type changes', () => {
    expect(setStopType([row('x', 'other', 'Yard 4')], 0, 'fuel')).toEqual([row('x', 'fuel')]);
    expect(fromRows([row('x', 'fuel', 'stale')]).otherStops).toEqual({ x: { purpose: 'fuel', label: '' } });
  });

  it('never lets a pickup and a drop trade places', () => {
    expect(canSwap(row('p', 'pickup'), row('f', 'fuel'))).toBe(true);
    expect(canSwap(row('d', 'drop'), row('d2', 'drop'))).toBe(true);
    expect(canSwap(row('p', 'pickup'), row('d', 'drop'))).toBe(false);
    expect(canSwap(row('p', 'pickup'), undefined)).toBe(false);
  });
});
