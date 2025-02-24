var  nsm_square = 
    /* color: #d63000 */
    /* displayProperties: [
      {
        "type": "rectangle"
      }
    ] */
    geometry;

///---------------------user input -----------------------///
// set path variable to your peatland polygon file 
//(format: '.shp', attribute 'ID' necessary, multiple features possible) in your assets 
//var aoi_all_path = "projects/gee_path_asset/to/polygonshape";

//or generate a spatial peatland shape according to the following file structure:


var aoi_all_path = nsm_square;
var aoi_peat = ee.FeatureCollection(aoi_all_path).first();
var geometry = aoi_peat.geometry()
///---------------------user input -----------------------///
//Script to Download ndwi monthly median images for specific peatlands
//Result: one image per month is exported with multiple bands (one band for each year in which data was available for this month)
// band names are: 'someRandomNumber_year-0month-0' i.e. '4_1999-011-0

//example amtsvenn: ids: EU_1623481, EU_1623480, peat shapes:  2373 

// set path variable and choose spatial peatland shape package
// edit your personal username and script directory name here
//var aoi_all_path = "projects/ee-rssm-wwumuenster/assets/Laura/peat_shapes_412_1";
// set folder name in your Google drive
var folder = ee.String('climate_ts').getInfo()
// set start & end year for trend analysis
var from_year = 1984
var to_year = 2024

var ID_selected_by_user = ee.String('nsm_square').getInfo()
//EU_1649249 //EU_1131534 //EU_1709975 //EU_1649727 //EU_2329517 ///EU_1029322  //EU_1710164 //EU_1666905 //EU_2293390 //EU_2213705 //EU_1648930 ///EU_2329600
///Puergschachen: EU_1131547


////-----------------------nothing to do anymore here - CLICK RUN and switch to task manager (upper right corner)---------//
//------------------------click each run button to initiate export -----------------------------//


///--------------------------------------define functions --------------------------------///

  
//var batch = require('users/fitoprincipe/geetools:batch')
  
var monthlyCWB = function(aoi){

var p_et = function(img){  
  // Apply the scaling factors to the appropriate bands.
  //var precipitation = img.select('total_precipitation_sum');
  //var evapo = img.select('total_evaporation_sum');
  //var cwb = precipitation.subtract(evapo).rename('CWB');
  
  var cwb = img.expression('(P-ET)', {
              'P': img.select('total_precipitation_sum'),
              'ET': img.select('total_evaporation_sum')
              }).rename('CWB');
  // copy properties and return climatic water balance
  var cwb_y = cwb.set("year", img.get("year"))
  var cwb_my = cwb_y.set("month", img.get("month"))

  return cwb_my
}



var CWB_ts = ee.ImageCollection("ECMWF/ERA5_LAND/MONTHLY_AGGR")
  .filterBounds(aoi)
  //.filterDate("1982-09-01", "1984-03-31")
  .select("total_precipitation_sum", "total_evaporation_sum")
  .map(p_et)
  .select("CWB")

var CWB_ts_all = CWB_ts.sort("year")

  
return(CWB_ts_all)


}
  
  
  
var funYearlyTs = function(monthColl, from, to, month, aoi){
// iterate over year list
  
  var year_list = ee.List.sequence(from, to);
  var coll_mon = year_list.map(function(year){
    //reduce collection to one image using median of the rasters
  var img_selected = monthColl.select("CWB").filter(ee.Filter.eq('year', year));
  var img = img_selected.toBands();
  var img_clipped = img.clip(aoi)
    var bandnum = img_clipped.bandNames().length();
  
    var img_named = img_clipped.float()

    return ee.Algorithms.If(ee.Number(bandnum).eq(0), 0, img_named);
  //return img
  });

  var coll_mon_clean = coll_mon.removeAll([0])
  var coll_mm =ee.ImageCollection(coll_mon_clean)
return coll_mm
  

}  

var funExport = function(monthcoll_cwb, number, aoi, folder, filename){
  
  
  var iter = ee.Number(number)
  print(iter, 'iter')
  var monthcoll_cwb_img = monthcoll_cwb.get(iter) 
  print(monthcoll_cwb_img, 'coll')


  Export.image.toDrive({
  image: monthcoll_cwb_img,
  region: aoi,
  scale: 30,
  description: filename,
  maxPixels: 200000000,
  folder: folder,   
});
}
  
/// -----------------------start export script ---------------------------------- ///



///-----------------------------------------------//
//Create Feature Collection of All Input Polygon Shapes
var aoi_all = ee.FeatureCollection(aoi_all_path)
print(aoi_all, 'All polygon shapes to extport')

//convert to polygon list to apply function on each shape
var aoi_L = aoi_all.toList(60000)

//get peatland IDs
var ID_names= aoi_L.map(function(aoi){
  var feat_aoi = ee.Feature(aoi)
  var filename = feat_aoi.get('ID')
  return filename
})
print(ID_names)

//get peatland index in export list
var ID_numbers= aoi_L.map(function(aoi){
  var feat_aoi = ee.Feature(aoi)
  var sys_id = feat_aoi.id()
  return sys_id
}) 
  




//get peatland IDs
var ID_num_selected= aoi_L.map(function(aoi){
  var feat_aoi = ee.Feature(aoi)
  var filename = feat_aoi.get('ID')
  var str_filename = ee.String(filename)
  var sys_id = feat_aoi.id()
  return ee.Algorithms.If(str_filename.equals(ID_selected_by_user), sys_id, 0)
}).removeAll([0])
print(ID_num_selected)
var str_num_selected = ee.String(ID_num_selected.get(0))



//var aoi = aoi_all.filter(ee.Filter.eq("system:index", str_num_selected)); 
var aoi = geometry
  
var CWB = monthlyCWB(aoi)

var month_list = ee.List.sequence(1,12)
var month_list_i = ee.List.sequence(-1,11)
//print(month_list.get(0), 'month_list_el')
var month_name_list = ee.List(['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'])
  var from = from_year
  var to = to_year  
  
var monthcoll_cwb = month_list.map(function(month){
  //select data for one month
  var monthCollection = CWB.select("CWB").filter(ee.Filter.eq("month", month));
  var monthColl = ee.ImageCollection(monthCollection);
  //print(monthColl, 'collection_band')
  
  //check if enough bands exist for calculating median
  var monthcoll_img = monthColl.toBands();
  //print('monthcoll_img',monthcoll_img)
  var bandnum_base = monthcoll_img.bandNames().length();
  var list_excl = ee.List([0, 1])
  //var check_cond_1 = ee.Algorithms.If(list_excl.contains(ee.Number(bandnum_base)), bandnum_base, 'multiband med');
  //print('check_cond_1',check_cond_1)
  
  //calculate monthly median
  var year_ts = ee.Algorithms.If(list_excl.contains(ee.Number(bandnum_base)), 0, funYearlyTs(monthColl, from, to, month, aoi));
  var yearColl = ee.ImageCollection(year_ts);
  //print('yearColl', yearColl)

  //check if enough bands exist for calculating trend
  var yearcoll_img_if = ee.Algorithms.If(list_excl.contains(ee.Number(bandnum_base)), 0, yearColl.toBands());
  //var month_name = ee.String(month).replace("\\.","-")
  var yearcoll_img = ee.Image(yearcoll_img_if).float()//.rename(month_name)
  
  return yearcoll_img_if
  
}).removeAll([0]);
  
print('export', monthcoll_cwb )  
//var cwb_export_coll= ee.ImageCollection(monthcoll_cwb)
//var size_list = cwb_export_coll.size()
//var length_size = ee.Number(size_list).subtract(1)
//print(length_size)
//var iter_list = ee.List.sequence(0,size_list)
//print(iter_list, 'export2')

var filename = ID_selected_by_user
//var filename_str = toString(filename)


var i = 0
var tasks_exported = Array.apply(null, {length: 12}).map(Number.call, Number) 
            .map(function(number){
             return funExport(monthcoll_cwb, number, aoi, folder, filename)});

