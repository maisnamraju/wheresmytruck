import { useState, useMemo, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { WizardStepper } from './wizard-stepper';
import { WizardFooter } from './wizard-footer';
import { StepShipmentDetails } from './step-shipment-details';
import { StepProductSelection } from './step-product-selection';
import { StepVehicleRecommendations } from './step-vehicle-recommendations';
import { StepVendorDispatch } from './step-vendor-dispatch';

// --- Types ---

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unitSize: string;
  unitsPerCase: number;
  caseWeightKg: string;
  caseVolumeCbm: string;
}

interface Plant {
  id: string;
  code: string;
  name: string;
}

interface Distributor {
  id: string;
  distributorCode: string;
  name: string;
  city: string;
}

interface VehicleAllocation {
  vehicleTypeId: string;
  vehicleTypeCode: string;
  vehicleTypeName: string;
  quantity: number;
  costPerTrip: number;
}

interface OptimizationResult {
  vehicles: VehicleAllocation[];
  totalCostIdr: number;
  totalCapacityKg: number;
  totalCapacityCbm: number;
  weightUtilizationPct: number;
  volumeUtilizationPct: number;
  vehicleCount: number;
}

interface CalculateResponse {
  totalWeightKg: number;
  totalVolumeCbm: number;
  totalCases: number;
  recommendations: OptimizationResult[];
}

interface VendorInfo {
  orgId: string;
  orgName: string;
  avgDeliveryHours: number | null;
  completedTrips: number;
}

interface DispatchSlotEntry {
  id: string;
  slotIndex: number;
  vendorOrgId: string;
  vendorOrgName: string;
  priority: number;
  status: string;
  broadcastOrderId: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  vehicleTypeName: string;
  vehicleTypeCode: string;
}

interface DispatchSlot {
  slotIndex: number;
  vehicleTypeName: string;
  vehicleTypeCode: string;
  entries: DispatchSlotEntry[];
}

interface DispatchStatusResponse {
  planId: string;
  planCode: string;
  planStatus: string;
  slots: DispatchSlot[];
}

interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

// --- Wizard Component ---

export function KonsinyasiWizard() {
  const queryClient = useQueryClient();

  // Wizard navigation state
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());

  // Step 1: Shipment details
  const [plantId, setPlantId] = useState('');
  const [distributorId, setDistributorId] = useState('');
  const [orderCategory, setOrderCategory] = useState('GT_LAND');

  // Step 2: Product selection
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  // Step 3: Recommendations
  const [recommendations, setRecommendations] = useState<CalculateResponse | null>(null);
  const [selectedRecIndex, setSelectedRecIndex] = useState<number | null>(null);

  // Step 4: Dispatch
  const [savedPlanId, setSavedPlanId] = useState<string | null>(null);
  const [vendorPriorities, setVendorPriorities] = useState<Record<number, string[]>>({});
  const [showDispatchStatus, setShowDispatchStatus] = useState(false);
  const [dispatchDate, setDispatchDate] = useState(new Date().toISOString().split('T')[0]);

  // --- Queries ---

  const { data: productsData } = useQuery({
    queryKey: ['products', { category: selectedCategory }],
    queryFn: () =>
      api.get<PaginatedResponse<Product>>(
        `/products?limit=100${selectedCategory ? `&category=${selectedCategory}` : ''}`
      ),
  });

  const { data: plantsData } = useQuery({
    queryKey: ['plants-list'],
    queryFn: () => api.get<PaginatedResponse<Plant>>('/plants?limit=100'),
  });

  const { data: distributorsData } = useQuery({
    queryKey: ['distributors-list'],
    queryFn: () => api.get<PaginatedResponse<Distributor>>('/distributors?limit=100'),
  });

  const { data: vendorsData } = useQuery({
    queryKey: ['consignment-vendors'],
    queryFn: () => api.get<VendorInfo[]>('/consignment/vendors'),
    enabled: currentStep === 3,
  });

  const { data: dispatchStatus, refetch: refetchDispatchStatus } = useQuery({
    queryKey: ['dispatch-status', savedPlanId],
    queryFn: () =>
      api.get<DispatchStatusResponse>(`/consignment/plans/${savedPlanId}/dispatch-status`),
    enabled: showDispatchStatus && !!savedPlanId,
    refetchInterval: 30000,
  });

  // --- Mutations ---

  const calculateMutation = useMutation({
    mutationFn: (data: {
      items: { productId: string; caseQuantity: number }[];
      plantId: string;
      distributorId: string;
      category: string;
    }) => api.post<CalculateResponse>('/consignment/calculate', data),
    onSuccess: (data) => {
      setRecommendations(data);
      setSelectedRecIndex(null);
      setSavedPlanId(null);
      markStepCompleted(1);
      setCurrentStep(2);
    },
  });

  const savePlanMutation = useMutation({
    mutationFn: (data: {
      plantId: string;
      distributorId: string;
      category: string;
      items: { productId: string; caseQuantity: number }[];
      selectedRecommendationIndex: number;
    }) => api.post<{ id: string; planCode: string }>('/consignment/plans', data),
    onSuccess: (data) => {
      setSavedPlanId(data.id);
      confirmMutation.mutate(data.id);
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (planId: string) =>
      api.post<{ deliveryOrder: { doNumber: string }; planCode: string; status: string }>(
        `/consignment/plans/${planId}/confirm`,
        {}
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['consignment-plans'] });
      markStepCompleted(2);
      setCurrentStep(3);
      initVendorPriorities();
    },
  });

  const dispatchMutation = useMutation({
    mutationFn: (data: {
      planId: string;
      deliveryDate: string;
      vendorPriorities: Array<{ slotIndex: number; vendors: string[] }>;
    }) =>
      api.post(`/consignment/plans/${data.planId}/dispatch`, {
        deliveryDate: data.deliveryDate,
        vendorPriorities: data.vendorPriorities,
      }),
    onSuccess: () => {
      setShowDispatchStatus(true);
      markStepCompleted(3);
      queryClient.invalidateQueries({ queryKey: ['consignment-plans'] });
    },
  });

  const escalateMutation = useMutation({
    mutationFn: (data: { planId: string; slotIndex: number }) =>
      api.post(`/consignment/plans/${data.planId}/slots/${data.slotIndex}/escalate`, {}),
    onSuccess: () => {
      refetchDispatchStatus();
    },
  });

  // --- Derived values ---

  const products = productsData?.data || [];
  const plants = plantsData?.data || [];
  const distributors = distributorsData?.data || [];
  const vendors = vendorsData || [];

  const selectedItems = Object.entries(quantities)
    .filter(([, qty]) => qty > 0)
    .map(([productId, caseQuantity]) => ({ productId, caseQuantity }));

  const totalCases = selectedItems.reduce((sum, item) => sum + item.caseQuantity, 0);
  const totalWeight = selectedItems.reduce((sum, item) => {
    const p = products.find((pr) => pr.id === item.productId);
    return sum + (p ? item.caseQuantity * Number(p.caseWeightKg) : 0);
  }, 0);
  const totalVolume = selectedItems.reduce((sum, item) => {
    const p = products.find((pr) => pr.id === item.productId);
    return sum + (p ? item.caseQuantity * Number(p.caseVolumeCbm) : 0);
  }, 0);

  const plantName = useMemo(
    () => plants.find((p) => p.id === plantId)?.name || '',
    [plants, plantId]
  );
  const distributorName = useMemo(
    () => distributors.find((d) => d.id === distributorId)?.name || '',
    [distributors, distributorId]
  );

  // --- Helpers ---

  const markStepCompleted = useCallback((step: number) => {
    setCompletedSteps((prev) => new Set([...prev, step]));
  }, []);

  const invalidateStepsFrom = useCallback((fromStep: number) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      for (let i = fromStep; i <= 3; i++) next.delete(i);
      return next;
    });
    if (fromStep <= 1) {
      setRecommendations(null);
      setSelectedRecIndex(null);
      setSavedPlanId(null);
    }
    if (fromStep <= 2) {
      setSelectedRecIndex(null);
      setSavedPlanId(null);
    }
  }, []);

  const getSlots = useCallback(() => {
    if (!recommendations || selectedRecIndex === null) return [];
    const rec = recommendations.recommendations[selectedRecIndex];
    const result: Array<{ slotIndex: number; vehicleTypeName: string; vehicleTypeCode: string }> =
      [];
    let idx = 0;
    for (const v of rec.vehicles) {
      for (let i = 0; i < v.quantity; i++) {
        result.push({
          slotIndex: idx,
          vehicleTypeName: v.vehicleTypeName,
          vehicleTypeCode: v.vehicleTypeCode,
        });
        idx++;
      }
    }
    return result;
  }, [recommendations, selectedRecIndex]);

  const initVendorPriorities = useCallback(() => {
    const slots = getSlots();
    const defaultOrder = [...vendors]
      .sort((a, b) => {
        if (a.avgDeliveryHours === null && b.avgDeliveryHours === null) return 0;
        if (a.avgDeliveryHours === null) return 1;
        if (b.avgDeliveryHours === null) return -1;
        return a.avgDeliveryHours - b.avgDeliveryHours;
      })
      .map((v) => v.orgId);
    const priorities: Record<number, string[]> = {};
    for (const slot of slots) {
      priorities[slot.slotIndex] = [...defaultOrder];
    }
    setVendorPriorities(priorities);
  }, [getSlots, vendors]);

  const handleMoveVendor = (slotIndex: number, fromIndex: number, direction: 'up' | 'down') => {
    setVendorPriorities((prev) => {
      const list = [...(prev[slotIndex] || [])];
      const toIndex = direction === 'up' ? fromIndex - 1 : fromIndex + 1;
      if (toIndex < 0 || toIndex >= list.length) return prev;
      [list[fromIndex], list[toIndex]] = [list[toIndex], list[fromIndex]];
      return { ...prev, [slotIndex]: list };
    });
  };

  const handleToggleVendor = (slotIndex: number, vendorOrgId: string) => {
    setVendorPriorities((prev) => {
      const list = prev[slotIndex] || [];
      if (list.includes(vendorOrgId)) {
        return { ...prev, [slotIndex]: list.filter((id) => id !== vendorOrgId) };
      } else {
        return { ...prev, [slotIndex]: [...list, vendorOrgId] };
      }
    });
  };

  // --- Step navigation ---

  const handleStepClick = (step: number) => {
    if (completedSteps.has(step) && step !== currentStep) {
      setCurrentStep(step);
    }
  };

  const handleBack = () => {
    if (currentStep > 0) setCurrentStep(currentStep - 1);
  };

  const handleNext = () => {
    switch (currentStep) {
      case 0:
        if (plantId && distributorId && orderCategory) {
          markStepCompleted(0);
          setCurrentStep(1);
        }
        break;
      case 1:
        if (selectedItems.length > 0) {
          calculateMutation.mutate({
            items: selectedItems,
            plantId,
            distributorId,
            category: orderCategory,
          });
        }
        break;
      case 2:
        if (selectedRecIndex !== null) {
          savePlanMutation.mutate({
            plantId,
            distributorId,
            category: orderCategory,
            items: selectedItems,
            selectedRecommendationIndex: selectedRecIndex,
          });
        }
        break;
      case 3:
        if (savedPlanId) {
          const priorities = Object.entries(vendorPriorities)
            .filter(([, vList]) => vList.length > 0)
            .map(([slotIndex, vendorList]) => ({
              slotIndex: Number(slotIndex),
              vendors: vendorList,
            }));
          dispatchMutation.mutate({
            planId: savedPlanId,
            deliveryDate: dispatchDate,
            vendorPriorities: priorities,
          });
        }
        break;
    }
  };

  // --- Invalidation on changes ---

  const handlePlantChange = (value: string) => {
    setPlantId(value);
    invalidateStepsFrom(1);
  };

  const handleDistributorChange = (value: string) => {
    setDistributorId(value);
    invalidateStepsFrom(1);
  };

  const handleCategoryChange = (value: string) => {
    setOrderCategory(value);
    invalidateStepsFrom(1);
  };

  const handleQuantityChange = (productId: string, quantity: number) => {
    setQuantities((prev) => ({ ...prev, [productId]: quantity }));
    invalidateStepsFrom(2);
  };

  // --- Next button config ---

  const nextConfig = useMemo(() => {
    switch (currentStep) {
      case 0:
        return {
          label: 'Next: Select Products',
          disabled: !plantId || !distributorId || !orderCategory,
          loading: false,
        };
      case 1:
        return {
          label: 'Calculate Recommendations',
          disabled: selectedItems.length === 0,
          loading: calculateMutation.isPending,
        };
      case 2:
        return {
          label: 'Confirm & Create Delivery Order',
          disabled: selectedRecIndex === null,
          loading: savePlanMutation.isPending || confirmMutation.isPending,
        };
      case 3:
        return {
          label: 'Confirm & Start Dispatch',
          disabled:
            showDispatchStatus ||
            Object.values(vendorPriorities).some((list) => list.length === 0),
          loading: dispatchMutation.isPending,
        };
      default:
        return { label: 'Next', disabled: true, loading: false };
    }
  }, [
    currentStep,
    plantId,
    distributorId,
    orderCategory,
    selectedItems.length,
    calculateMutation.isPending,
    selectedRecIndex,
    savePlanMutation.isPending,
    confirmMutation.isPending,
    showDispatchStatus,
    vendorPriorities,
    dispatchMutation.isPending,
  ]);

  // --- Render ---

  return (
    <div className="mt-4 flex flex-col border rounded-lg bg-white overflow-hidden">
      <WizardStepper
        currentStep={currentStep}
        completedSteps={completedSteps}
        onStepClick={handleStepClick}
        disabled={showDispatchStatus}
      />

      <div className="flex-1 p-6 min-h-[500px]">
        {currentStep === 0 && (
          <StepShipmentDetails
            plantId={plantId}
            distributorId={distributorId}
            orderCategory={orderCategory}
            plants={plants}
            distributors={distributors}
            onPlantChange={handlePlantChange}
            onDistributorChange={handleDistributorChange}
            onCategoryChange={handleCategoryChange}
          />
        )}

        {currentStep === 1 && (
          <StepProductSelection
            products={products}
            quantities={quantities}
            selectedCategory={selectedCategory}
            totalCases={totalCases}
            totalWeight={totalWeight}
            totalVolume={totalVolume}
            onQuantityChange={handleQuantityChange}
            onCategoryChange={setSelectedCategory}
          />
        )}

        {currentStep === 2 && recommendations && (
          <StepVehicleRecommendations
            recommendations={recommendations}
            selectedRecIndex={selectedRecIndex}
            onSelectRecommendation={setSelectedRecIndex}
            plantName={plantName}
            distributorName={distributorName}
            orderCategory={orderCategory}
          />
        )}

        {currentStep === 3 && (
          <StepVendorDispatch
            slots={getSlots()}
            vendors={vendors}
            vendorPriorities={vendorPriorities}
            dispatchDate={dispatchDate}
            onMoveVendor={handleMoveVendor}
            onToggleVendor={handleToggleVendor}
            onDispatchDateChange={setDispatchDate}
            showDispatchStatus={showDispatchStatus}
            dispatchStatus={dispatchStatus}
            onEscalate={(slotIndex) => {
              if (savedPlanId) {
                escalateMutation.mutate({ planId: savedPlanId, slotIndex });
              }
            }}
            escalatePending={escalateMutation.isPending}
            savedPlanId={savedPlanId}
          />
        )}
      </div>

      {!showDispatchStatus && (
        <WizardFooter
          currentStep={currentStep}
          onBack={handleBack}
          onNext={handleNext}
          nextDisabled={nextConfig.disabled}
          nextLoading={nextConfig.loading}
          nextLabel={nextConfig.label}
          showBack={currentStep > 0}
        />
      )}
    </div>
  );
}
