import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

// Icons - I don't remember all of these, so I'll just keep the ones we need.
import { ArrowLeft, Plus, Minus, Upload, Save } from 'lucide-react';

// Custom stuff
import { pressureTestAPI } from '../services/api';
import { validateImageFile } from '../utils/helpers';

const StartPressureTest = () => {
  const navigate = useNavigate();

  // basic state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [projectTitle, setProjectTitle] = useState('');
  
  // floors is a bit messy, but let's just stick with a nested array for now
  const [floors, setFloors] = useState([
    {
      floorName: '',
      locations: [
        {
          locationName: '',
          startPressure: '',
          startImage: null,
          startImagePreview: null, // just a base64 string
        }
      ]
    }
  ]);

  // --- floor stuff ---
  const addNewFloor = () => {
    const moreFloors = [
      ...floors,
      {
        floorName: '',
        locations: [
          { locationName: '', startPressure: '', startImage: null, startImagePreview: null }
        ]
      }
    ];
    setFloors(moreFloors);
  };

  const deleteFloor = (floorIdx) => {
    if (floors.length === 1) return; // don't delete last one
    const updated = floors.filter((_, i) => i !== floorIdx);
    setFloors(updated);
  };

  const updateFloorName = (floorIdx, value) => {
    const updated = [...floors];
    updated[floorIdx].floorName = value;
    setFloors(updated);
  };

  // --- location stuff ---
  const addLocationToFloor = (floorIdx) => {
    const updated = [...floors];
    updated[floorIdx].locations.push({
      locationName: '',
      startPressure: '',
      startImage: null,
      startImagePreview: null
    });
    setFloors(updated);
  };

  const removeLocationFromFloor = (floorIdx, locIdx) => {
    const updated = [...floors];
    if (updated[floorIdx].locations.length > 1) {
      updated[floorIdx].locations.splice(locIdx, 1);
      setFloors(updated);
    }
  };

  const updateLocationField = (floorIdx, locIdx, field, value) => {
    const updated = [...floors];
    updated[floorIdx].locations[locIdx][field] = value;
    setFloors(updated);
  };

  // --- image handler ---
  const handleImageUpload = (floorIdx, locIdx, file) => {
    try {
      validateImageFile(file); // may throw

      const updated = [...floors];
      updated[floorIdx].locations[locIdx].startImage = file;

      // Probably overkill, but let's generate preview
      const reader = new FileReader();
      reader.onload = (ev) => {
        updated[floorIdx].locations[locIdx].startImagePreview = ev.target.result;
        setFloors(updated);
      };
      reader.readAsDataURL(file);

    } catch (err) {
      alert(err.message || 'Invalid file');
    }
  };

  // --- form validation ---
  const validateForm = () => {
    if (!projectTitle.trim()) {
      alert('Project name is required');
      return false;
    }

    for (let i = 0; i < floors.length; i++) {
      if (!floors[i].floorName.trim()) {
        alert(`Floor ${i+1} is missing a name`);
        return false;
      }

      for (let j = 0; j < floors[i].locations.length; j++) {
        const loc = floors[i].locations[j];
        if (!loc.locationName.trim()) {
          alert(`Floor ${i+1}, Location ${j+1} needs a name`);
          return false;
        }
        if (!loc.startPressure || Number(loc.startPressure) <= 0) {
          alert(`Floor ${i+1}, Location ${j+1} has invalid pressure value`);
          return false;
        }
        if (!(loc.startImage instanceof File)) {
          alert(`Floor ${i+1}, Location ${j+1} must have an image`);
          return false;
        }
      }
    }

    return true;
  };

  // --- form submit ---
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('projectName', projectTitle);

      // We only send previews + meta in JSON part
      const floorsPayload = floors.map(f => ({
        floorName: f.floorName,
        locations: f.locations.map(l => ({
          locationName: l.locationName,
          startPressure: parseFloat(l.startPressure),
          startImagePreview: l.startImagePreview || '' // fallback empty string
        }))
      }));
      formData.append('floors', JSON.stringify(floorsPayload));

      // now append actual files separately
      floors.forEach((f, fi) => {
        f.locations.forEach((l, li) => {
          if (l.startImage instanceof File) {
            const field = `floors[${fi}].locations[${li}].startImage`;
            formData.append(field, l.startImage);
          }
        });
      });

      // Debugging - I sometimes log everything here
      for (let [k, v] of formData.entries()) {
        console.log(k, v);
      }

      await pressureTestAPI.createTest(formData);
      alert('Pressure test successfully started!');
      navigate('/');

    } catch (err) {
      console.error('Could not start pressure test', err);
      alert('Something went wrong. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- render ---
  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="container mx-auto px-4 max-w-4xl">
        <div className="flex items-center mb-8">
          <button
            onClick={() => navigate('/')}
            className="flex items-center text-gray-600 hover:text-gray-800 mr-4"
          >
            <ArrowLeft className="w-5 h-5 mr-2" />
            Back
          </button>
          <h1 className="text-3xl font-bold text-gray-900">Start Pressure Test</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">
          <div className="card p-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Project Name *
            </label>
            <input
              type="text"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              className="input"
              placeholder="Enter project title"
              required
            />
          </div>

          {floors.map((f, fi) => (
            <div key={fi} className="card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-medium text-gray-900">
                  Floor {fi + 1}
                </h3>
                {floors.length > 1 && (
                  <button
                    type="button"
                    onClick={() => deleteFloor(fi)}
                    className="btn btn-danger flex items-center"
                  >
                    <Minus className="w-4 h-4 mr-1" />
                    Remove Floor
                  </button>
                )}
              </div>

              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Floor Name *
                </label>
                <input
                  type="text"
                  value={f.floorName}
                  onChange={(e) => updateFloorName(fi, e.target.value)}
                  className="input"
                  placeholder="e.g., Ground Floor"
                  required
                />
              </div>

              <div className="space-y-4">
                <h4 className="font-medium text-gray-800">Locations</h4>
                {f.locations.map((loc, li) => (
                  <div key={li} className="bg-gray-50 p-4 rounded-lg">
                    <div className="flex items-center justify-between mb-3">
                      <h5 className="font-medium text-gray-700">
                        Location {li + 1}
                      </h5>
                      {f.locations.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeLocationFromFloor(fi, li)}
                          className="text-red-600 hover:text-red-800 flex items-center text-sm"
                        >
                          <Minus className="w-4 h-4 mr-1" /> Remove Location
                        </button>
                      )}
                    </div>

                    <div className="grid md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Location Name *
                        </label>
                        <input
                          type="text"
                          value={loc.locationName}
                          onChange={(e) =>
                            updateLocationField(fi, li, 'locationName', e.target.value)
                          }
                          className="input"
                          placeholder="e.g., Kitchen"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Start Pressure (kg) *
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={loc.startPressure}
                          onChange={(e) =>
                            updateLocationField(fi, li, 'startPressure', e.target.value)
                          }
                          className="input"
                          placeholder="e.g., 10"
                          required
                        />
                      </div>
                    </div>

                    <div className="mt-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Start Image *
                      </label>
                      <div className="flex items-center space-x-4">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) =>
                            handleImageUpload(fi, li, e.target.files[0])
                          }
                          className="hidden"
                          id={`img-${fi}-${li}`}
                        />
                        <label
                          htmlFor={`img-${fi}-${li}`}
                          className="btn btn-secondary flex items-center cursor-pointer"
                        >
                          <Upload className="w-4 h-4 mr-2" /> Choose Photo
                        </label>
                        {loc.startImagePreview && (
                          <img
                            src={loc.startImagePreview}
                            alt="Preview"
                            className="image-preview rounded-lg border"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => addLocationToFloor(fi)}
                  className="btn btn-secondary flex items-center w-full"
                >
                  <Plus className="w-4 h-4 mr-2" /> Add Location
                </button>
              </div>
            </div>
          ))}

          <div className="flex flex-col sm:flex-row gap-4">
            <button
              type="button"
              onClick={addNewFloor}
              className="btn btn-secondary flex items-center"
            >
              <Plus className="w-4 h-4 mr-2" /> Add Floor
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary flex items-center justify-center flex-1"
            >
              {isSubmitting ? (
                <div className="spinner mr-2" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              {isSubmitting ? 'Starting Test...' : 'Start Pressure Test'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default StartPressureTest;
