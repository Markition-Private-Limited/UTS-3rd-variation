import { NextRequest, NextResponse, connection } from 'next/server'

// Returns a self-contained HTML page (loaded inside an <iframe> in the sidebar)
// that shows the driving route on a Leaflet + OpenStreetMap map.
// The Google Routes API (already enabled) supplies the polyline; OSM tiles are
// free and require no additional API key.
export async function GET(req: NextRequest) {
  await connection()

  const pickup  = req.nextUrl.searchParams.get('pickup')?.trim()  ?? ''
  const dropoff = req.nextUrl.searchParams.get('dropoff')?.trim() ?? ''

  if (pickup.length < 3 || dropoff.length < 3) {
    return new NextResponse('Missing pickup or dropoff', { status: 400 })
  }

  const apiKey = process.env.GOOGLE_MAPS_API_KEY
  if (!apiKey) {
    return new NextResponse('Maps not configured', { status: 503 })
  }

  // Fetch the driving route polyline from the Routes API (already enabled on this key).
  let encodedPolyline = ''
  try {
    const routesRes = await fetch(
      'https://routes.googleapis.com/directions/v2:computeRoutes',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'routes.polyline.encodedPolyline',
        },
        body: JSON.stringify({
          origin:      { address: pickup },
          destination: { address: dropoff },
          travelMode:  'DRIVE',
        }),
      },
    )
    if (routesRes.ok) {
      const data = (await routesRes.json()) as {
        routes?: Array<{ polyline?: { encodedPolyline?: string } }>
      }
      encodedPolyline = data.routes?.[0]?.polyline?.encodedPolyline ?? ''
    }
  } catch {
    // Render an empty map on failure.
  }

  // The HTML page loads Leaflet from unpkg and draws the route client-side.
  // OpenStreetMap tiles are free and open with no API key required.
  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin=""/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin=""></script>
<style>
*{margin:0;padding:0;box-sizing:border-box;}
html,body,#map{width:100%;height:100%;overflow:hidden;}
.leaflet-control-attribution{font-size:8px!important;line-height:1.3!important;background:rgba(255,255,255,0.7)!important;}
.leaflet-control-attribution a{color:#71717a!important;}
</style>
</head>
<body>
<div id="map"></div>
<script>
var map=L.map('map',{zoomControl:false,attributionControl:true,scrollWheelZoom:false,dragging:false,doubleClickZoom:false,boxZoom:false,keyboard:false,tap:false,touchZoom:false});
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{
  attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxZoom:19
}).addTo(map);

var enc=${JSON.stringify(encodedPolyline)};

function decodePoly(s){
  var i=0,lat=0,lng=0,pts=[],sh=0,res=0,b,dlat,dlng;
  while(i<s.length){
    sh=res=0;
    do{b=s.charCodeAt(i++)-63;res|=(b&31)<<sh;sh+=5;}while(b>=32);
    dlat=((res&1)?~(res>>1):(res>>1));
    sh=res=0;
    do{b=s.charCodeAt(i++)-63;res|=(b&31)<<sh;sh+=5;}while(b>=32);
    dlng=((res&1)?~(res>>1):(res>>1));
    lat+=dlat;lng+=dlng;
    pts.push([lat/1e5,lng/1e5]);
  }
  return pts;
}

if(enc){
  var pts=decodePoly(enc);
  L.polyline(pts,{color:'#09090b',weight:4.5,opacity:0.85}).addTo(map);
  var co={radius:6,fillOpacity:1,weight:2.5,color:'#fff'};
  L.circleMarker(pts[0],Object.assign({},co,{fillColor:'#09090b'})).addTo(map);
  L.circleMarker(pts[pts.length-1],Object.assign({},co,{fillColor:'#ef4444'})).addTo(map);
  map.fitBounds(L.polyline(pts).getBounds().pad(0.18));
}else{
  map.setView([51.505,-0.09],10);
}
</script>
</body>
</html>`

  return new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  })
}
