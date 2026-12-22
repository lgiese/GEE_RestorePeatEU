/***************************************************************
 * Export of the monthly climatic water balance (CWB = P - ET)
 * from ERA5-Land (monthly aggregates) for a study area.
 *
 * Output: 12 exports (one image per month), each with one
 *         band per year, e.g. 'CWB_1984', 'CWB_1985', ...
 * Unit:   m
 ***************************************************************/

// ======================= USER INPUT ======================= //

// Study area: drawn geometry (import 'nsm_square')
var aoi = nsm_square;

// Alternative: select a polygon from an asset via its 'ID' attribute
// var aoi = ee.FeatureCollection('projects/<your-project>/assets/<peat_shapes>')
//   .filter(ee.Filter.eq('ID', 'EU_1623481'))
//   .geometry();

var CONFIG = {
  name:      'nsm_square',  // Prefix for file names
  folder:    'climate_ts',  // Folder in Google Drive
  startYear: 1984,
  endYear:   2024,
  scale:     30             // Export resolution in m (native ERA5-Land: ~11 km)
};

// ===================== DATA PREPARATION ===================== //

/**
 * Computes the climatic water balance for an ERA5-Land image.
 * Note: In ERA5, evaporation is negative (ECMWF sign convention),
 * therefore CWB = P + E.
 */
function computeCWB(img) {
  var cwb = img.select('total_precipitation_sum')
    .add(img.select('total_evaporation_sum'))
    .rename('CWB');
  return cwb.copyProperties(img, ['system:time_start']);
}

var cwbCollection = ee.ImageCollection('ECMWF/ERA5_LAND/MONTHLY_AGGR')
  .filterBounds(aoi)
  .filter(ee.Filter.calendarRange(CONFIG.startYear, CONFIG.endYear, 'year'))
  .map(computeCWB);

/**
 * Creates a multiband image for a given month with one band per year.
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

print('Study area', aoi);
print('Total number of CWB images', cwbCollection.size());

// Client-side loop: only creates the 12 export tasks (no computation)
for (var month = 1; month <= 12; month++) {
  var monthStr = ('0' + month).slice(-2);
  var fileName = CONFIG.name + '_CWB_' + monthStr;
  var image    = monthlyStack(month);

  print('Month ' + monthStr, image.bandNames());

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
// -> Then start each export in the "Tasks" tab (upper right corner).
