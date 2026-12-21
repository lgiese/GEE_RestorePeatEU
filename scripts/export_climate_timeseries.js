/***************************************************************
 * Export der monatlichen klimatischen Wasserbilanz (CWB = P - ET)
 * aus ERA5-Land (monatliche Aggregate) für ein Untersuchungsgebiet.
 *
 * Ergebnis: 12 Exporte (ein Bild pro Monat), jeweils mit einem
 *           Band pro Jahr, z. B. 'CWB_1984', 'CWB_1985', ...
 * Einheit:  mm
 ***************************************************************/

// ======================= USER INPUT ======================= //

// Untersuchungsgebiet: gezeichnete Geometrie (Import 'nsm_square')
var aoi = nsm_square;

// Alternativ: Polygon aus einem Asset über das Attribut 'ID' wählen
// var aoi = ee.FeatureCollection('projects/<dein-projekt>/assets/<peat_shapes>')
//   .filter(ee.Filter.eq('ID', 'EU_1623481'))
//   .geometry();

var CONFIG = {
  name:      'nsm_square',  // Präfix für Dateinamen
  folder:    'climate_ts',  // Ordner in Google Drive
  startYear: 1984,
  endYear:   2024,
  scale:     30             // Export-Auflösung in m (siehe Hinweis unten)
};

// ===================== DATENAUFBEREITUNG ===================== //

/**
 * Berechnet die klimatische Wasserbilanz für ein ERA5-Land-Bild.
 * Hinweis: In ERA5 ist die Verdunstung negativ (ECMWF-Konvention),
 * daher gilt CWB = P + E. Umrechnung von m in mm.
 */
function computeCWB(img) {
  var cwb = img.select('total_precipitation_sum')
    .add(img.select('total_evaporation_sum'))
    .multiply(1000)
    .rename('CWB');
  return cwb.copyProperties(img, ['system:time_start']);
}

var cwbCollection = ee.ImageCollection('ECMWF/ERA5_LAND/MONTHLY_AGGR')
  .filterBounds(aoi)
  .filter(ee.Filter.calendarRange(CONFIG.startYear, CONFIG.endYear, 'year'))
  .map(computeCWB);

/**
 * Erstellt für einen Monat ein Multiband-Bild mit einem Band pro Jahr.
 */
function monthlyStack(month) {
  var coll = cwbCollection
    .filter(ee.Filter.calendarRange(month, month, 'month'))
    .sort('system:time_start');

  var bandNames = coll.aggregate_array('system:time_start').map(function (t) {
    return ee.String('CWB_').cat(ee.Date(t).format('YYYY'));
  });

  return coll.toBands()
    .rename(bandNames)
    .clip(aoi)
    .toFloat();
}

// ========================== EXPORT ========================== //

print('Untersuchungsgebiet', aoi);
print('Anzahl CWB-Bilder gesamt', cwbCollection.size());

for (var month = 1; month <= 12; month++) {
  var monthStr = ('0' + month).slice(-2);
  var fileName = CONFIG.name + '_CWB_' + monthStr;
  var image    = monthlyStack(month);

  print('Monat ' + monthStr, image.bandNames());

  Export.image.toDrive({
    image:          image,
    description:    fileName,
    fileNamePrefix: fileName,
    folder:         CONFIG.folder,
    region:         aoi,
    scale:          CONFIG.scale,
    maxPixels:      1e9
  });
}
// -> Anschließend im Tab "Tasks" (oben rechts) jeden Export starten.
