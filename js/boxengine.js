/* Boxengine: Box2D (planck.js) adapter in web pixel units.
   The official game uses Box2D; world length unit = 1 physics unit * PTW(20) px.
   Coordinates are world px; velocities exposed to gameplay code are px per 1/60s step
   (same convention as Matter.js) while planck internally works in px/s. */
(function () {
  'use strict';
  const pl = window.planck;
  if (!pl) throw new Error('planck.js not loaded');
  const PTW = 20;
  // Scale Box2D internal tolerances (linearSlop, maxTranslation, sleep tolerance...) to px units.
  pl.Settings.lengthUnitsPerMeter = PTW;
  const V = (x, y) => new pl.Vec2(x, y);
  const STEPS = 60;
  let activeWorld = null;
  let nextId = 1;

  class PBody {
    constructor(shape, opts) {
      opts = opts || {};
      const world = activeWorld;
      if (!world) throw new Error('Boxengine: no active world');
      this.id = nextId++;
      this._isPBody = true;
      this._worldRef = world;
      this.plugin = null;
      this._isStatic = !!opts.isStatic;
      this._shape = shape;
      this._pb = world._world.createBody({
        type: this._isStatic ? 'static' : 'dynamic',
        position: V(shape.x, shape.y),
        angle: opts.angle || 0,
        fixedRotation: !!opts.fixedRotation,
        bullet: !!opts.bullet,
        allowSleep: opts.allowSleep !== false
      });
      this._pb.setUserData(this);
      this._density = opts.density === undefined ? 1 : +opts.density;
      this._friction = opts.friction === undefined ? 0.2 : +opts.friction;
      this._restitution = opts.restitution === undefined ? 0 : +opts.restitution;
      this._group = 0;
      this._fix = null;
      this._makeFixture();
      this._pos = { x: shape.x, y: shape.y };
      this._vel = { x: 0, y: 0 };
      this._angle = opts.angle || 0;
      this._av = 0;
      this._mass = this._pb.getMass();
      this._bounds = { min: { x: 0, y: 0 }, max: { x: 0, y: 0 } };
      this._pvx = 0; this._pvy = 0;
      this.sync();
    }
    _makeShape() {
      const s = this._shape;
      if (s.kind === 'circle') return new pl.Circle(V(0, 0), s.r);
      if (s.kind === 'box') return new pl.Box(s.w / 2, s.h / 2);
      if (s.kind === 'poly') return new pl.Polygon(s.verts.map(v => V(v.x, v.y)));
      throw new Error('Boxengine: bad shape kind ' + s.kind);
    }
    _makeFixture() {
      const fd = {
        density: this._density / (PTW * PTW),
        friction: this._friction,
        restitution: this._restitution
      };
      const f = this._pb.createFixture(this._makeShape(), fd);
      if (this._group) f.setFilterGroupIndex(this._group);
      this._fix = f;
      this._pb.resetMassData();
    }
    _rebuildFixture() {
      if (this._fix) { try { this._pb.destroyFixture(this._fix); } catch (e) { /* ignore */ } this._fix = null; }
      this._makeFixture();
    }
    sync() {
      const pb = this._pb;
      const p = pb.getPosition(), v = pb.getLinearVelocity();
      this._pos.x = p.x; this._pos.y = p.y;
      this._vel.x = v.x / STEPS; this._vel.y = v.y / STEPS;
      this._angle = pb.getAngle();
      this._av = pb.getAngularVelocity() / STEPS;
      this._mass = pb.getMass();
      const s = this._shape, c = Math.cos(this._angle), sn = Math.sin(this._angle);
      let hx, hy;
      if (s.kind === 'circle') { hx = hy = s.r; }
      else if (s.kind === 'box') {
        hx = Math.abs(c) * s.w / 2 + Math.abs(sn) * s.h / 2;
        hy = Math.abs(sn) * s.w / 2 + Math.abs(c) * s.h / 2;
      } else {
        let mx = 0, my = 0;
        for (const q of s.verts) { mx = Math.max(mx, Math.abs(q.x)); my = Math.max(my, Math.abs(q.y)); }
        hx = Math.abs(c) * mx + Math.abs(sn) * my;
        hy = Math.abs(sn) * mx + Math.abs(c) * my;
      }
      this._bounds.min.x = p.x - hx; this._bounds.min.y = p.y - hy;
      this._bounds.max.x = p.x + hx; this._bounds.max.y = p.y + hy;
    }
    get position() { return this._pos; }
    get velocity() { return this._vel; }
    get angle() { return this._angle; }
    get angularVelocity() { return this._av; }
    get mass() { return this._mass; }
    get isStatic() { return this._isStatic; }
    get bounds() { return this._bounds; }
    get fixture() { return this._fix; }

    scale(sx, sy) {
      const s = this._shape;
      if (s.kind === 'circle') s.r *= sx;
      else if (s.kind === 'box') { s.w *= sx; s.h *= (sy === undefined ? sx : sy); }
      else if (s.kind === 'poly') { for (const q of s.verts) { q.x *= sx; q.y *= (sy === undefined ? sx : sy); } }
      this._rebuildFixture();
    }
    setDensity(d) {
      this._density = +d;
      if (this._fix) {
        try { this._fix.setDensity(this._density / (PTW * PTW)); } catch (e) { /* ignore */ }
      }
      this._pb.resetMassData();
    }
    setGroup(g) {
      this._group = g | 0;
      if (this._fix) this._fix.setFilterGroupIndex(this._group);
    }
    setDamping(d) {
      this._pb.setLinearDamping(+d || 0);
    }
    applyForceFX(fx, fy, wake) {
      this._pb.applyForceToCenter(V(fx || 0, fy || 0), wake !== false);
    }
    applyImpulseFX(ix, iy) {
      const c = this._pb.getWorldCenter();
      this._pb.applyLinearImpulse(V(ix || 0, iy || 0), V(c.x, c.y), true);
    }
    wake() { this._pb.setAwake(true); }
    sleep() { this._pb.setAwake(false); }
    isAwake() { return this._pb.isAwake(); }
  }

  function makeBody(shape, opts) {
    return new PBody(shape, opts);
  }

  const Bodies = {
    circle(x, y, r, opts) { return makeBody({ kind: 'circle', x: x, y: y, r: Math.max(0.5, r) }, opts); },
    rectangle(x, y, w, h, opts) { return makeBody({ kind: 'box', x: x, y: y, w: Math.max(1, w), h: Math.max(1, h) }, opts); },
    polygon(x, y, verts, opts) { return makeBody({ kind: 'poly', x: x, y: y, verts: verts }, opts); }
  };

  const Body = {
    setVelocity(b, v) {
      if (!b) return;
      b._pb.setLinearVelocity(V((+v.x || 0) * STEPS, (+v.y || 0) * STEPS));
      b._pb.setAwake(true);
      b.sync();
    },
    setAngularVelocity(b, w) {
      if (!b) return;
      b._pb.setAngularVelocity((+w || 0) * STEPS);
      b._pb.setAwake(true);
      b.sync();
    },
    setPosition(b, p) {
      if (!b) return;
      b._pb.setTransform(V(p.x, p.y), b._pb.getAngle());
      b._pb.setAwake(true);
      b.sync();
    },
    setAngle(b, a) {
      if (!b) return;
      b._pb.setTransform(b._pb.getPosition(), +a || 0);
      b._pb.setAwake(true);
      b.sync();
    },
    setDensity(b, d) { if (b) { b.setDensity(d); b.sync(); } },
    scale(b, sx, sy) { if (b) { b.scale(sx, sy); b.sync(); } },
    setStatic(b, flag) { /* not supported: bodies keep their authored type */ },
    wake(b) { if (b) b.wake(); }
  };

  const Composite = {
    add(world, obj) {
      if (!obj) return;
      if (obj._isJoint) {
        world.joints.push(obj);
        world._world.createJoint(obj._pj);
        return;
      }
      if (obj._isPBody) {
        if (world.bodies.indexOf(obj) < 0) world.bodies.push(obj);
        return;
      }
      if (obj.bodies) { for (const b of obj.bodies) Composite.add(world, b); }
    },
    remove(world, obj) {
      if (!obj) return;
      if (obj._isJoint) {
        world.joints = world.joints.filter(j => j !== obj);
        try { world._world.destroyJoint(obj._pj); } catch (e) { /* ignore */ }
        obj._destroyed = true;
        return;
      }
      if (obj._isPBody) {
        world.bodies = world.bodies.filter(b => b !== obj);
        try { world._world.destroyBody(obj._pb); } catch (e) { /* ignore */ }
        obj._destroyed = true;
      }
    },
    allBodies(world) { return world.bodies.slice(); },
    allConstraints(world) { return world.joints.slice(); },
    allComposites() { return []; }
  };

  function makeJoint(engine, d) {
    const A = d.bodyA._pb, B = d.bodyB._pb;
    const collide = !!d.collideConnected;
    let pj;
    const hasAnchor = (d.anchorX !== undefined && d.anchorY !== undefined);
    const anchor = hasAnchor ? V(d.anchorX, d.anchorY) : undefined;
    if (d.kind === 'weld') {
      pj = new pl.WeldJoint({
        localAnchorA: V(d.ax || 0, d.ay || 0),
        localAnchorB: V(d.bx || 0, d.by || 0),
        collideConnected: collide
      }, A, B, anchor);
    } else if (d.kind === 'revolute') {
      pj = new pl.RevoluteJoint({
        localAnchorA: V(d.ax || 0, d.ay || 0),
        localAnchorB: V(d.bx || 0, d.by || 0),
        referenceAngle: (typeof d.referenceAngle === 'number') ? d.referenceAngle : undefined,
        enableMotor: !!d.motor,
        motorSpeed: +d.motorSpeed || 0,
        maxMotorTorque: d.maxTorque === undefined ? 10000 : +d.maxTorque,
        enableLimit: !!d.limit,
        lowerAngle: +d.lower || 0,
        upperAngle: +d.upper || 0,
        collideConnected: collide
      }, A, B, anchor);
    } else if (d.kind === 'prismatic') {
      const axis = V(d.axisX || 1, d.axisY || 0);
      pj = new pl.PrismaticJoint({
        localAnchorA: V(d.ax || 0, d.ay || 0),
        localAnchorB: V(d.bx || 0, d.by || 0),
        enableMotor: !!d.motor,
        motorSpeed: +d.motorSpeed || 0,
        maxMotorForce: d.maxForce === undefined ? 10000 : +d.maxForce,
        enableLimit: !!d.limit,
        lowerTranslation: +d.lower || 0,
        upperTranslation: +d.upper || 0,
        collideConnected: collide
      }, A, B, anchor, axis);
    } else if (d.kind === 'distance') {
      pj = new pl.DistanceJoint({
        localAnchorA: V(d.ax || 0, d.ay || 0),
        localAnchorB: V(d.bx || 0, d.by || 0),
        length: d.length,
        frequencyHz: d.frequency === undefined ? 4 : +d.frequency,
        dampingRatio: d.damping === undefined ? 0.5 : +d.damping,
        collideConnected: collide
      }, A, B);
    } else {
      throw new Error('Boxengine: unknown joint kind ' + d.kind);
    }
    const w = {
      _isJoint: true,
      kind: d.kind,
      _pj: pj,
      bodyA: d.bodyA,
      bodyB: d.bodyB,
      breakable: !!d.breakable,
      breakForce: +d.breakForce || 0,
      meta: d.meta || null,
      getJointAngle() { return pj.getJointAngle ? pj.getJointAngle() : 0; },
      getJointTranslation() { return pj.getJointTranslation ? pj.getJointTranslation() : 0; },
      getJointSpeed() { return pj.getJointSpeed ? pj.getJointSpeed() : 0; },
      setMotorSpeed(v) { if (pj.setMotorSpeed) pj.setMotorSpeed(v); },
      enableMotor(flag) { if (pj.enableMotor) pj.enableMotor(!!flag); },
      setLimits(lo, hi) {
        if (d.kind === 'revolute' && pj.setLimits) pj.setLimits(lo, hi);
        else if (d.kind === 'prismatic' && pj.setLimits) pj.setLimits(lo, hi);
      },
      getReactionForce(invDt) { return pj.getReactionForce ? pj.getReactionForce(invDt || STEPS) : { x: 0, y: 0 }; },
      getReactionTorque(invDt) { return pj.getReactionTorque ? pj.getReactionTorque(invDt || STEPS) : 0; }
    };
    return w;
  }

  const Engine = {
    create(opts) {
      const g0 = (opts && opts.gravity) || { x: 0, y: 0 };
      const world = { engine: null, bodies: [], joints: [], _world: new pl.World({ gravity: V(+g0.x || 0, +g0.y || 0), allowSleep: true }) };
      const engine = {
        world: world,
        gravity: { x: +g0.x || 0, y: +g0.y || 0, scale: 0.001 },
        _pending: [],
        _onCollision: null,
        _opts: opts || {}
      };
      world.engine = engine;
      activeWorld = world;
      world._world.on('begin-contact', (contact) => {
        let fa, fb;
        try { fa = contact.getFixtureA(); fb = contact.getFixtureB(); } catch (e) { return; }
        if (!fa || !fb) return;
        const ba = fa.getBody(), bb = fb.getBody();
        const pa = ba.getUserData(), pb = bb.getUserData();
        if (!pa || !pb) return;
        const va = ba.getLinearVelocity(), vb = bb.getLinearVelocity();
        const vaStep = { x: va.x / STEPS, y: va.y / STEPS };
        const vbStep = { x: vb.x / STEPS, y: vb.y / STEPS };
        const p1 = ba.getPosition(), p2 = bb.getPosition();
        let nx = p2.x - p1.x, ny = p2.y - p1.y;
        const l = Math.hypot(nx, ny);
        if (l > 1e-6) { nx /= l; ny /= l; } else { nx = 1; ny = 0; }
        engine._pending.push({
          bodyA: pa, bodyB: pb, va: vaStep, vb: vbStep,
          collision: { normal: { x: nx, y: ny } }
        });
      });
      return engine;
    },
    update(engine, ms) {
      const world = engine.world;
      // Official worldAttributes.simulationIterations = 50 is the native solver budget;
      // Box2D planck defaults (8 velocity / 3 position) are used for stable stacking.
      world._world.step(1 / 60, 8, 3);
      const pairs = engine._pending;
      engine._pending = [];
      if (pairs.length && engine._onCollision) engine._onCollision({ pairs: pairs });
      for (const b of world.bodies) b.sync();
    },
    /* Sync fixture proxies & create initial contacts, then sleep all dynamic bodies so the level
       stays exactly as authored until a bird or blast wakes an island (official start state). */
    sleepInitial(engine) {
      const w = engine.world._world;
      for (const b of engine.world.bodies) {
        try { b._pb.synchronizeFixtures(); } catch (e) { /* ignore */ }
      }
      try { w.findNewContacts(); } catch (e) { /* ignore */ }
      for (const b of engine.world.bodies) {
        if (!b.isStatic) b._pb.setAwake(false);
      }
    },
    addJoint(engine, d) {
      const j = makeJoint(engine, d);
      Composite.add(engine.world, j);
      return j;
    },
    removeJoint(engine, j) {
      Composite.remove(engine.world, j);
    },
    applyForce(body, fx, fy, wake) {
      if (body && !body.isStatic) body.applyForceFX(fx, fy, wake);
    },
    setGroup(body, g) {
      if (body) body.setGroup(g);
    },
    wake(body) { if (body) body.wake(); }
  };

  function on(engine, evt, cb) {
    if (evt === 'collisionStart') engine._onCollision = cb;
  }

  window.Box2D = { Engine, Bodies, Body, Composite, Events: { on }, PTW };
})();
