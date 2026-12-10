(function (global) {
  var HQ = [30.018, 31.435];
  var SITES = {
    HQ: {
      latlng: HQ,
      title: "Schneider Electric",
      meta: "5th Settlement, New Cairo",
      pinClass: "pin-hq"
    },
    Box1: {
      latlng: [30.0210, 31.4364],
      title: "Electricity Box 1",
      meta: "North feeder",
      pinClass: "pin-box"
    },
    Box2: {
      latlng: [30.0169, 31.4388],
      title: "Electricity Box 2",
      meta: "East feeder",
      pinClass: "pin-box"
    },
    Box3: {
      latlng: [30.0150, 31.4336],
      title: "Electricity Box 3",
      meta: "South feeder",
      pinClass: "pin-box"
    },
    Box4: {
      latlng: [30.0196, 31.4312],
      title: "Electricity Box 4",
      meta: "West feeder",
      pinClass: "pin-box"
    }
  };

  function addTiles(map) {
    L.tileLayer("cairo-tiles/{z}/{x}/{y}.png", {
      minZoom: 14,
      maxZoom: 18,
      attribution: "Tiles &copy; Esri"
    }).addTo(map);
  }

  function pinIcon(pinClass) {
    return L.divIcon({
      className: "sl-pin " + pinClass,
      html:
        '<div class="sl-pin-body">' +
        '<span class="sl-pin-lamp"></span>' +
        '<span class="sl-pin-box"></span>' +
        "</div>",
      iconSize: [28, 36],
      iconAnchor: [14, 34]
    });
  }

  function createHqMap(elementId, options) {
    options = options || {};
    var pad = 0.007;
    var bounds = L.latLngBounds(
      [HQ[0] - pad, HQ[1] - pad],
      [HQ[0] + pad, HQ[1] + pad]
    );
    var map = L.map(elementId, {
      minZoom: 14,
      maxZoom: 18,
      maxBounds: bounds,
      maxBoundsViscosity: 0.85,
      zoomControl: true,
      attributionControl: true
    });
    addTiles(map);
    map.setView(HQ, 15);

    var markers = {};
    Object.keys(SITES).forEach(function (id) {
      var site = SITES[id];
      var marker = L.marker(site.latlng, {
        icon: pinIcon(site.pinClass + " pin-on"),
        keyboard: true,
        title: site.title,
        zIndexOffset: id === "HQ" ? 400 : 0
      }).addTo(map);
      marker.bindTooltip(
        '<div class="sl-tip"><b>' + site.title + "</b><span>" + site.meta + "</span></div>",
        { direction: "top", offset: [0, -12], opacity: 1, className: "sl-tooltip" }
      );
      marker.on("click", function () {
        if (typeof options.onPinClick === "function") {
          options.onPinClick(id, site);
        }
      });
      markers[id] = marker;
    });

    function setPinModes(sites) {
      sites = sites || {};
      Object.keys(markers).forEach(function (id) {
        var s = sites[id] || {};
        var mode = s.shutdown || s.control === "Off" ? "off" : s.control === "LoadShedding" ? "shed" : "on";
        var base = SITES[id] && SITES[id].pinClass ? SITES[id].pinClass : "pin-box";
        markers[id].setIcon(pinIcon(base + " pin-" + mode));
      });
    }

    return { map: map, markers: markers, sites: SITES, setPinModes: setPinModes };
  }

  function fetchReadings() {
    return fetch("/api/readings", { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("readings " + res.status);
      return res.json();
    });
  }

  function selectSite(id) {
    return fetch("/api/select?site=" + encodeURIComponent(id), { method: "POST" }).then(function (res) {
      return res.json();
    });
  }

  function setControl(id, mode) {
    return fetch(
      "/api/control?site=" + encodeURIComponent(id) + "&mode=" + encodeURIComponent(mode),
      { method: "POST" }
    ).then(function (res) {
      return res.json();
    });
  }

  function openPanel() {
    return fetch("/api/open-panel", { method: "POST" }).then(function (res) {
      return res.json();
    });
  }

  global.MapCore = {
    SITES: SITES,
    createHqMap: createHqMap,
    createCairoBadrMap: createHqMap,
    fetchReadings: fetchReadings,
    selectSite: selectSite,
    setControl: setControl,
    openPanel: openPanel
  };
})(window);
